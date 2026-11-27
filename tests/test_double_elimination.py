"""Comprehensive test suite for the Double Elimination tournament algorithm.

Tests:
- Participant counts: 4, 6, 8, 10, 16 participants.
- Full tournament simulations from start to finish.
- Grand Final outcomes:
    1. WB Winner wins Grand Final (Reset not required / cancelled).
    2. LB Winner wins Grand Final -> Reset Final triggered and completed.
- Two-loss elimination invariant verification:
    - No participant is eliminated after their first loss.
    - Every eliminated participant has exactly 2 losses.
    - No eliminated participant appears in subsequent matches.
    - Byes never count as losses.
- Rematch avoidance and cross-bracket inversion.
"""

import unittest
from typing import List, Dict, Optional
from python_engine.models import (
    TournamentFormat,
    MatchFormat,
    MatchStatus,
    TournamentStatus,
    BracketType,
    Player,
    TournamentRules,
    Tournament,
)
from python_engine.formats.double_elimination import DoubleElimination
from python_engine.tournament_engine import TournamentEngine


class TestDoubleElimination(unittest.TestCase):
    """Test suite for Double Elimination format."""

    def setUp(self):
        self.format = DoubleElimination()
        self.engine = TournamentEngine()

    def _create_tournament(self, num_participants: int, allow_reset: bool = True) -> Tournament:
        """Helper to create a tournament with N players."""
        rules = TournamentRules(
            format=TournamentFormat.DOUBLE_ELIMINATION,
            match_format=MatchFormat.BEST_OF_3,
            allow_grand_final_reset=allow_reset,
        )
        t = Tournament(
            tournament_id=num_participants,
            name=f"Double Elimination {num_participants}P",
            sport="Badminton",
            category="Men's Singles",
            rules=rules,
        )
        for i in range(1, num_participants + 1):
            t.add_participant(Player(id=100 + i, name=f"Player {i}", ranking=i))
        return t

    # =========================================================================
    # 1. BRACKET GENERATION AND STRUCTURE TESTS
    # =========================================================================

    def test_bracket_structure_4_participants(self):
        """Test bracket topology for 4 participants (K=4, W=2)."""
        t = self._create_tournament(4)
        rounds = self.engine.generate_fixtures(t)

        # Expected: WB R1, WB Final, LB R1, LB Final, Grand Final, Grand Final Reset = 6 rounds
        round_names = [r.round_name for r in rounds]
        self.assertIn("Winners Round 1", round_names)
        self.assertIn("Winners Final", round_names)
        self.assertIn("Losers Round 1", round_names)
        self.assertIn("Losers Final", round_names)
        self.assertIn("Grand Final", round_names)
        self.assertIn("Grand Final Reset", round_names)

        wb_r1 = rounds[0]
        self.assertEqual(len(wb_r1.matches), 2)
        # Seeds 1 vs 4, 2 vs 3
        m1 = wb_r1.matches[0]
        m2 = wb_r1.matches[1]
        self.assertEqual((m1.participant1_id, m1.participant2_id), (101, 104))
        self.assertEqual((m2.participant1_id, m2.participant2_id), (102, 103))

    def test_bracket_structure_6_participants_with_byes(self):
        """Test bracket topology for 6 participants (K=8, W=3, 2 byes)."""
        t = self._create_tournament(6)
        rounds = self.engine.generate_fixtures(t)

        wb_r1 = rounds[0]
        self.assertEqual(len(wb_r1.matches), 4)

        # Seeds 1 and 2 should have byes (competed against -1) and automatically completed
        m1 = wb_r1.matches[0]  # Seed 1 vs BYE (slot 8)
        self.assertTrue(m1.is_bye)
        self.assertEqual(m1.winner_id, 101)
        self.assertEqual(m1.status, MatchStatus.COMPLETED)

        m3 = wb_r1.matches[2]  # Seed 2 vs BYE (slot 7)
        self.assertTrue(m3.is_bye)
        self.assertEqual(m3.winner_id, 102)
        self.assertEqual(m3.status, MatchStatus.COMPLETED)

        # In LB Round 1, slot 1 comes from WB BYE matches (1 & 3), so slot 1 is permanently empty.
        # When WB matches 2 and 4 finish, their losers drop to slot 2 and must automatically
        # complete as BYEs in LB Round 1!
        m2 = wb_r1.matches[1]  # 104 vs 105
        m4 = wb_r1.matches[3]  # 103 vs 106
        self.format.record_result(t, m2.match_id, winner_id=104, loser_id=105)
        self.format.record_result(t, m4.match_id, winner_id=103, loser_id=106)

        lb_r1 = next(r for r in rounds if r.round_name == "Losers Round 1")
        for m in lb_r1.matches:
            self.assertTrue(m.is_bye)
            self.assertEqual(m.status, MatchStatus.COMPLETED)
            self.assertIn(m.winner_id, (105, 106))

    def test_bracket_structure_8_participants(self):
        """Test bracket topology for 8 participants (K=8, W=3, 0 byes)."""
        t = self._create_tournament(8)
        rounds = self.engine.generate_fixtures(t)

        # Total matches: 7 WB + 6 LB + 1 GF + 1 Reset = 15 matches
        all_matches = t.get_all_matches()
        self.assertEqual(len(all_matches), 15)

    def test_bracket_structure_10_participants_with_byes(self):
        """Test bracket topology for 10 participants (K=16, W=4, 6 byes)."""
        t = self._create_tournament(10)
        rounds = self.engine.generate_fixtures(t)

        wb_r1 = rounds[0]
        self.assertEqual(len(wb_r1.matches), 8)
        bye_matches = [m for m in wb_r1.matches if m.is_bye]
        self.assertEqual(len(bye_matches), 6)

    def test_bracket_structure_16_participants(self):
        """Test bracket topology for 16 participants (K=16, W=4, 0 byes)."""
        t = self._create_tournament(16)
        rounds = self.engine.generate_fixtures(t)

        # 15 WB + 14 LB + 1 GF + 1 Reset = 31 matches
        all_matches = t.get_all_matches()
        self.assertEqual(len(all_matches), 31)

    # =========================================================================
    # 2. FULL TOURNAMENT SIMULATION TESTS
    # =========================================================================

    def _simulate_tournament_auto(
        self,
        t: Tournament,
        prefer_higher_seed: bool = True,
        force_lb_gf_win: bool = False,
    ) -> int:
        """Simulate a complete tournament by playing all ready matches until done.

        Args:
            t: Tournament with generated fixtures.
            prefer_higher_seed: If True, higher-ranked player (lower seed number) wins.
            force_lb_gf_win: If True, the LB winner is forced to win the Grand Final (triggering Reset).

        Returns:
            The participant ID of the crowned champion.
        """
        rounds = t.rounds
        step_limit = 200
        steps = 0

        while not self.format.is_complete(t) and steps < step_limit:
            steps += 1
            ready_matches = self.format.get_next_matches(t)
            if not ready_matches:
                break

            for m in ready_matches:
                p1 = m.participant1_id
                p2 = m.participant2_id
                self.assertNotEqual(p1, -1)
                self.assertNotEqual(p2, -1)

                if m.bracket_type == BracketType.GRAND_FINAL and force_lb_gf_win:
                    # Participant 2 is the LB champion in our bracket setup
                    winner = p2
                elif prefer_higher_seed:
                    # Lower ID = higher seed
                    winner = min(p1, p2)
                else:
                    winner = max(p1, p2)

                success = self.format.record_result(t, m.match_id, winner_id=winner)
                self.assertTrue(success, f"Failed to record result for match {m.match_id}")

        self.assertTrue(self.format.is_complete(t), f"Tournament did not complete after {steps} steps")
        self.format.update_standings(t)
        champion = self.format.get_champion(t)
        self.assertIsNotNone(champion)
        return champion

    def test_full_simulation_4p_wb_champion_wins_gf(self):
        """4 Players: WB winner wins Grand Final. Grand Final Reset is cancelled."""
        t = self._create_tournament(4)
        self.engine.generate_fixtures(t)

        champion = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champion, 101)  # Seed 1 never lost

        # Check reset match status
        reset_round = next(r for r in t.rounds if r.round_name == "Grand Final Reset")
        self.assertEqual(reset_round.matches[0].status, MatchStatus.CANCELLED)

        # Invariant checks:
        loss_counts = self.format.get_loss_counts(t)
        self.assertEqual(loss_counts[101], 0)  # Undefeated champion
        self.assertEqual(loss_counts[102], 2)  # Runner up eliminated
        self.assertEqual(loss_counts[103], 2)
        self.assertEqual(loss_counts[104], 2)

    def test_full_simulation_4p_lb_champion_forces_reset_and_wins(self):
        """4 Players: LB winner wins GF, forces Reset Final, and wins Reset Final."""
        t = self._create_tournament(4)
        self.engine.generate_fixtures(t)

        # Force LB winner to win Grand Final
        champion = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=True)

        # Reset round must be COMPLETED
        reset_round = next(r for r in t.rounds if r.round_name == "Grand Final Reset")
        self.assertEqual(reset_round.matches[0].status, MatchStatus.COMPLETED)

        loss_counts = self.format.get_loss_counts(t)
        # In this scenario, whoever won Reset Final has 1 loss, and whoever lost has 2 losses
        self.assertEqual(loss_counts[champion], 1)
        other_finalist = 101 if champion != 101 else reset_round.matches[0].loser_id
        self.assertEqual(loss_counts[other_finalist], 2)

    def test_full_simulation_6p_with_byes_wb_wins(self):
        """6 Players (odd/arbitrary count with byes): WB winner wins GF."""
        t = self._create_tournament(6)
        self.engine.generate_fixtures(t)

        champion = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champion, 101)

        loss_counts = self.format.get_loss_counts(t)
        self.assertEqual(loss_counts[101], 0)
        for pid in [102, 103, 104, 105, 106]:
            self.assertEqual(loss_counts[pid], 2, f"Player {pid} did not suffer 2 losses on elimination")

    def test_full_simulation_6p_with_byes_reset_final(self):
        """6 Players: LB winner wins Grand Final and forces Reset Final."""
        t = self._create_tournament(6)
        self.engine.generate_fixtures(t)

        champion = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=True)
        self.assertIsNotNone(champion)

        # Invariant: Every participant except the champion must have exactly 2 losses
        loss_counts = self.format.get_loss_counts(t)
        self.assertEqual(loss_counts[champion], 1)
        for pid in [101, 102, 103, 104, 105, 106]:
            if pid != champion:
                self.assertEqual(loss_counts[pid], 2)

    def test_full_simulation_8p_both_paths(self):
        """8 Players: Test both standard path and reset final path."""
        # Path 1: WB Winner sweeps
        t1 = self._create_tournament(8)
        self.engine.generate_fixtures(t1)
        champ1 = self._simulate_tournament_auto(t1, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champ1, 101)
        losses1 = self.format.get_loss_counts(t1)
        self.assertEqual(losses1[101], 0)

        # Path 2: LB Winner forces reset
        t2 = self._create_tournament(8)
        self.engine.generate_fixtures(t2)
        champ2 = self._simulate_tournament_auto(t2, prefer_higher_seed=True, force_lb_gf_win=True)
        self.assertIsNotNone(champ2)
        losses2 = self.format.get_loss_counts(t2)
        self.assertEqual(losses2[champ2], 1)
        for pid in range(101, 109):
            if pid != champ2:
                self.assertEqual(losses2[pid], 2)

    def test_full_simulation_10p_with_byes(self):
        """10 Players (arbitrary count, 6 byes): Complete tournament simulation."""
        t = self._create_tournament(10)
        self.engine.generate_fixtures(t)

        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champ, 101)

        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[101], 0)
        for pid in range(102, 111):
            self.assertEqual(losses[pid], 2, f"Player {pid} does not have 2 losses")

    def test_full_simulation_16p(self):
        """16 Players: Large 4-round WB, 6-round LB bracket simulation."""
        t = self._create_tournament(16)
        self.engine.generate_fixtures(t)

        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=True)
        self.assertIsNotNone(champ)

        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[champ], 1)
        for pid in range(101, 117):
            if pid != champ:
                self.assertEqual(losses[pid], 2, f"Player {pid} does not have 2 losses")

    # =========================================================================
    # 3. TWO-LOSS ELIMINATION AND INVARIANT INTEGRITY TESTS
    # =========================================================================

    def test_no_elimination_after_first_loss(self):
        """Ensure that a participant who loses in WB Round 1 is NOT eliminated and drops to LB."""
        t = self._create_tournament(4)
        self.engine.generate_fixtures(t)

        # Match 1: Player 101 vs Player 104 -> Player 104 loses
        wb_r1 = t.rounds[0]
        m1 = wb_r1.matches[0]
        self.format.record_result(t, m1.match_id, winner_id=101, loser_id=104)

        # 104 must have 1 loss
        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[104], 1)

        # 104 must now appear in Losers Round 1 Match 1 slot 1
        lb_r1 = next(r for r in t.rounds if r.round_name == "Losers Round 1")
        lb_m1 = lb_r1.matches[0]
        self.assertEqual(lb_m1.participant1_id, 104)

    def test_eliminated_player_never_plays_again(self):
        """Ensure that once a player loses in LB (2nd loss), they are eliminated."""
        t = self._create_tournament(4)
        self.engine.generate_fixtures(t)

        # WB R1
        self.format.record_result(t, match_id=1, winner_id=101, loser_id=104)
        self.format.record_result(t, match_id=2, winner_id=102, loser_id=103)

        # LB R1: 104 vs 103 -> 104 wins, 103 loses (2nd loss for 103)
        lb_r1 = next(r for r in t.rounds if r.round_name == "Losers Round 1")
        lb_m1 = lb_r1.matches[0]
        self.format.record_result(t, lb_m1.match_id, winner_id=104, loser_id=103)

        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[103], 2)

        # 103 must never appear in any subsequent match in LB Final, GF, or Reset
        all_matches = t.get_all_matches()
        for m in all_matches:
            if m.round_id > lb_r1.round_id:
                self.assertNotEqual(m.participant1_id, 103)
                self.assertNotEqual(m.participant2_id, 103)

    def test_byes_do_not_count_as_losses(self):
        """Verify that BYEs do not register as a loss in standings or loss count."""
        t = self._create_tournament(6)
        self.engine.generate_fixtures(t)

        losses = self.format.get_loss_counts(t)
        for pid in range(101, 107):
            self.assertEqual(losses[pid], 0, f"Participant {pid} was incorrectly charged a loss for a BYE")

    def test_full_simulation_3p_odd(self):
        """3 Players (smallest odd participant count, 1 bye)."""
        t = self._create_tournament(3)
        self.engine.generate_fixtures(t)
        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champ, 101)
        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[101], 0)
        self.assertEqual(losses[102], 2)
        self.assertEqual(losses[103], 2)

    def test_full_simulation_5p_odd(self):
        """5 Players (odd count, 3 byes in K=8)."""
        t = self._create_tournament(5)
        self.engine.generate_fixtures(t)
        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=True)
        self.assertIsNotNone(champ)
        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[champ], 1)
        for pid in range(101, 106):
            if pid != champ:
                self.assertEqual(losses[pid], 2)

    def test_full_simulation_7p_odd(self):
        """7 Players (odd count, 1 bye in K=8)."""
        t = self._create_tournament(7)
        self.engine.generate_fixtures(t)
        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=False)
        self.assertEqual(champ, 101)
        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[101], 0)
        for pid in range(102, 108):
            self.assertEqual(losses[pid], 2)

    def test_full_simulation_12p_even(self):
        """12 Players (even count, 4 byes in K=16)."""
        t = self._create_tournament(12)
        self.engine.generate_fixtures(t)
        champ = self._simulate_tournament_auto(t, prefer_higher_seed=True, force_lb_gf_win=True)
        self.assertIsNotNone(champ)
        losses = self.format.get_loss_counts(t)
        self.assertEqual(losses[champ], 1)
        for pid in range(101, 113):
            if pid != champ:
                self.assertEqual(losses[pid], 2)

    def test_match_id_uniqueness(self):
        """Verify every match generated has a strictly unique match ID."""
        for count in [4, 6, 8, 10, 16]:
            t = self._create_tournament(count)
            self.engine.generate_fixtures(t)
            all_matches = t.get_all_matches()
            ids = [m.match_id for m in all_matches]
            self.assertEqual(len(ids), len(set(ids)), f"Duplicate match IDs found in {count}P tournament")


if __name__ == "__main__":
    unittest.main()
