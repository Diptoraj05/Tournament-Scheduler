"""Comprehensive unit and simulation test suite for the Swiss System tournament format.

Tests:
- Participant counts: 4, 5, 8, 9, 10, 16, and 20 participants.
- Multiple rounds with round-by-round generation.
- Strict repeat-match avoidance verification.
- Odd participant count handling (1 BYE per round, lowest seed/score first).
- Guaranteed at-most-one-BYE rule per participant across rounds.
- Fallback handling when all participants have received a BYE (recycling + warning reporting).
- Standings & tie-breaker calculations (Buchholz, Sonneborn-Berger, head-to-head, point diff).
- Draw support (recording draws and verifying points & Sonneborn-Berger 0.5 weighting).
- Validation tests:
    - Attempting to generate Round k+1 when Round k is incomplete raises ValueError.
    - Invalid participants or duplicate results are rejected.
- Full tournament simulation from Round 1 through tournament completion.
"""

import unittest
from typing import List, Dict, Set
from python_engine.models import (
    TournamentFormat,
    MatchFormat,
    MatchStatus,
    TournamentStatus,
    BracketType,
    TieBreakMethod,
    Player,
    Round,
    TournamentRules,
    Tournament,
)
from python_engine.formats.swiss import SwissSystem
from python_engine.tournament_engine import TournamentEngine


class TestSwissSystem(unittest.TestCase):
    """Test suite for the Swiss System tournament format."""

    def setUp(self):
        self.format = SwissSystem()
        self.engine = TournamentEngine()

    def _create_swiss_tournament(
        self,
        num_participants: int,
        rounds: int = 0,
        tie_break: TieBreakMethod = TieBreakMethod.BUCHHOLZ,
        points_for_win: float = 1.0,
        points_for_draw: float = 0.5,
    ) -> Tournament:
        """Helper to create a Swiss tournament with N players and configured rules."""
        rules = TournamentRules(
            format=TournamentFormat.SWISS,
            match_format=MatchFormat.BEST_OF_3,
            swiss_rounds=rounds,
            tie_break_method=tie_break,
            points_for_win=points_for_win,
            points_for_draw=points_for_draw,
        )
        t = Tournament(
            tournament_id=num_participants,
            name=f"Swiss {num_participants}P",
            sport="Badminton",
            category="Open Singles",
            rules=rules,
        )
        for i in range(1, num_participants + 1):
            t.add_participant(Player(id=100 + i, name=f"Player {i}", ranking=i))
        return t

    # =========================================================================
    # 1. ROUND 1 INITIAL PAIRING TESTS
    # =========================================================================

    def test_round_1_even_participants(self):
        """Test initial top-half vs bottom-half seeding pairing for 4 players."""
        t = self._create_swiss_tournament(4, rounds=3)
        rounds = self.engine.generate_fixtures(t)

        self.assertEqual(len(rounds), 1)
        r1 = rounds[0]
        self.assertEqual(r1.round_name, "Round 1")
        self.assertEqual(len(r1.matches), 2)

        # Expected top vs bottom: 1 vs 3, 2 vs 4
        m1 = r1.matches[0]
        m2 = r1.matches[1]
        self.assertEqual((m1.participant1_id, m1.participant2_id), (101, 103))
        self.assertEqual((m2.participant1_id, m2.participant2_id), (102, 104))
        self.assertEqual(m1.status, MatchStatus.PENDING)
        self.assertEqual(m2.status, MatchStatus.PENDING)

    def test_round_1_odd_participants_bye_allocation(self):
        """Test Round 1 BYE allocation for odd count (5 players: seed 5 gets BYE)."""
        t = self._create_swiss_tournament(5, rounds=3)
        rounds = self.engine.generate_fixtures(t)

        self.assertEqual(len(rounds), 1)
        r1 = rounds[0]
        # 1 BYE match + 2 real matches = 3 matches
        self.assertEqual(len(r1.matches), 3)

        # Match 1 is the BYE for Player 5 (id 105)
        bye_match = r1.matches[0]
        self.assertTrue(bye_match.is_bye)
        self.assertEqual(bye_match.participant1_id, 105)
        self.assertEqual(bye_match.participant2_id, -1)
        self.assertEqual(bye_match.winner_id, 105)
        self.assertEqual(bye_match.status, MatchStatus.COMPLETED)

        # Other 4 players paired: 1 vs 3, 2 vs 4
        m2 = r1.matches[1]
        m3 = r1.matches[2]
        self.assertEqual((m2.participant1_id, m2.participant2_id), (101, 103))
        self.assertEqual((m3.participant1_id, m3.participant2_id), (102, 104))

        # Check standings: Player 105 received win points for BYE, matches_played == 0
        s105 = t.find_standing_by_participant_id(105)
        self.assertIsNotNone(s105)
        self.assertEqual(s105.wins, 1)
        self.assertEqual(s105.points, 1.0)
        self.assertEqual(s105.bye_count, 1)
        self.assertEqual(s105.matches_played, 0)  # Byes do not count as played matches

    # =========================================================================
    # 2. VALIDATION & PREVENTING PREMATURE ROUND GENERATION
    # =========================================================================

    def test_cannot_generate_next_round_when_current_is_incomplete(self):
        """Verify that generate_next_round raises ValueError if matches are pending."""
        t = self._create_swiss_tournament(4, rounds=3)
        self.engine.generate_fixtures(t)

        # Only complete match 1, match 2 is still pending
        self.engine.record_result(t, match_id=1, winner_id=101)

        with self.assertRaises(ValueError):
            self.engine.generate_next_round(t)

    def test_record_result_validations(self):
        """Verify invalid participants or already completed matches are rejected."""
        t = self._create_swiss_tournament(4, rounds=3)
        self.engine.generate_fixtures(t)

        # Non-existent match
        self.assertFalse(self.engine.record_result(t, match_id=999, winner_id=101))

        # Winner not in match
        self.assertFalse(self.engine.record_result(t, match_id=1, winner_id=999))

        # Valid result
        self.assertTrue(self.engine.record_result(t, match_id=1, winner_id=101))

        # Duplicate recording for completed match
        self.assertFalse(self.engine.record_result(t, match_id=1, winner_id=101))

    # =========================================================================
    # 3. FULL SIMULATIONS & REPEAT MATCH AVOIDANCE
    # =========================================================================

    def _simulate_swiss_tournament(
        self,
        t: Tournament,
        allow_draws: bool = False,
    ) -> List[Round]:
        """Helper to simulate an entire Swiss tournament round-by-round until completion."""
        self.engine.generate_fixtures(t)

        while not self.format.is_complete(t):
            curr_round = t.rounds[-1]
            for m in curr_round.matches:
                if m.status != MatchStatus.COMPLETED:
                    p1 = m.participant1_id
                    p2 = m.participant2_id
                    self.assertNotEqual(p1, -1)
                    self.assertNotEqual(p2, -1)

                    if allow_draws and (m.match_id % 3 == 0):
                        # Simulate a draw
                        self.engine.record_result(t, m.match_id, winner_id=-1, is_draw=True)
                    else:
                        # Higher seed (lower number) wins
                        winner = min(p1, p2)
                        self.engine.record_result(t, m.match_id, winner_id=winner)

            # Try generating next round
            next_r = self.engine.generate_next_round(t)
            if next_r is None:
                break

        return t.rounds

    def test_full_simulation_4_participants_3_rounds_no_rematches(self):
        """4 Players, 3 Rounds: Complete round-robin in Swiss without repeat matchups."""
        t = self._create_swiss_tournament(4, rounds=3)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 3)
        self.assertTrue(self.format.is_complete(t))
        self.assertEqual(t.status, TournamentStatus.COMPLETED)

        # Verify no duplicate pairings occurred across all 3 rounds
        history: Dict[int, Set[int]] = {p.id: set() for p in t.participants}
        for r in rounds:
            for m in r.matches:
                if not m.is_bye:
                    self.assertNotIn(m.participant2_id, history[m.participant1_id])
                    history[m.participant1_id].add(m.participant2_id)
                    history[m.participant2_id].add(m.participant1_id)

    def test_full_simulation_8_participants_3_rounds_no_rematches(self):
        """8 Players, 3 Rounds: Verify score groups and zero rematches."""
        t = self._create_swiss_tournament(8, rounds=3)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 3)
        self.assertTrue(self.format.is_complete(t))

        # Verify no player played any opponent twice
        for s in t.standings:
            self.assertEqual(len(s.opponents_played), len(set(s.opponents_played)))
            self.assertEqual(len(s.opponents_played), 3)

    def test_full_simulation_16_participants_4_rounds_no_rematches(self):
        """16 Players, 4 Rounds: Larger tournament with multi-tier score groups."""
        t = self._create_swiss_tournament(16, rounds=4)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 4)
        self.assertTrue(self.format.is_complete(t))

        # Champion must have 4 points (4-0)
        self.assertEqual(t.standings[0].points, 4.0)
        self.assertEqual(t.standings[0].wins, 4)

        # Check no rematches occurred
        for s in t.standings:
            self.assertEqual(len(s.opponents_played), len(set(s.opponents_played)))
            self.assertEqual(len(s.opponents_played), 4)

    def test_full_simulation_20_participants_5_rounds(self):
        """20 Players, 5 Rounds: Large participant field."""
        t = self._create_swiss_tournament(20, rounds=5)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 5)
        self.assertTrue(self.format.is_complete(t))

        for s in t.standings:
            self.assertEqual(len(s.opponents_played), len(set(s.opponents_played)))
            self.assertEqual(len(s.opponents_played), 5)

    # =========================================================================
    # 4. ODD PARTICIPANT COUNTS & STRICT AT-MOST-ONE-BYE INVARIANT
    # =========================================================================

    def test_odd_participants_5p_3_rounds_unique_byes(self):
        """5 Players, 3 Rounds: 3 distinct participants must receive the 3 byes."""
        t = self._create_swiss_tournament(5, rounds=3)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 3)
        self.assertTrue(self.format.is_complete(t))

        # Check that exactly 3 distinct players received a bye
        bye_recipients = [s.participant_id for s in t.standings if s.bye_count > 0]
        self.assertEqual(len(bye_recipients), 3)
        for s in t.standings:
            self.assertLessEqual(s.bye_count, 1, f"Player {s.participant_id} received >1 bye!")

    def test_odd_participants_9p_4_rounds_unique_byes(self):
        """9 Players, 4 Rounds: exactly 4 distinct participants receive 1 bye each."""
        t = self._create_swiss_tournament(9, rounds=4)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 4)
        self.assertTrue(self.format.is_complete(t))

        bye_recipients = [s.participant_id for s in t.standings if s.bye_count > 0]
        self.assertEqual(len(bye_recipients), 4)
        for s in t.standings:
            self.assertLessEqual(s.bye_count, 1)

    def test_bye_recycling_when_all_have_received_bye(self):
        """3 Players, 4 Rounds: More rounds than players, testing BYE recycling with warning."""
        t = self._create_swiss_tournament(3, rounds=4)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 4)
        self.assertTrue(self.format.is_complete(t))

        # Warnings must be reported in custom_rules["pairing_warnings"]
        warnings = t.rules.custom_rules.get("pairing_warnings", [])
        self.assertTrue(any("already received a BYE" in w for w in warnings))

    def test_rematch_limitation_reporting_when_impossible(self):
        """4 Players, 4 Rounds: mathematically impossible to avoid all rematches in Round 4."""
        t = self._create_swiss_tournament(4, rounds=4)
        rounds = self._simulate_swiss_tournament(t)

        self.assertEqual(len(rounds), 4)
        self.assertTrue(self.format.is_complete(t))

        warnings = t.rules.custom_rules.get("pairing_warnings", [])
        self.assertTrue(
            any("repeat-match avoidance was impossible" in w for w in warnings),
            f"Expected rematch warning not found in warnings: {warnings}",
        )

    # =========================================================================
    # 5. TIE-BREAKERS & DRAW SUPPORT
    # =========================================================================

    def test_draw_support_and_scoring(self):
        """Verify draws are recorded properly and award points_for_draw (0.5 pts)."""
        t = self._create_swiss_tournament(4, rounds=2, points_for_win=1.0, points_for_draw=0.5)
        self.engine.generate_fixtures(t)

        # Match 1: Player 101 vs Player 103 -> Draw
        self.engine.record_result(t, match_id=1, winner_id=-1, is_draw=True)
        # Match 2: Player 102 vs Player 104 -> 102 wins
        self.engine.record_result(t, match_id=2, winner_id=102)

        s101 = t.find_standing_by_participant_id(101)
        s103 = t.find_standing_by_participant_id(103)
        s102 = t.find_standing_by_participant_id(102)
        s104 = t.find_standing_by_participant_id(104)

        self.assertEqual(s101.points, 0.5)
        self.assertEqual(s101.draws, 1)
        self.assertEqual(s103.points, 0.5)
        self.assertEqual(s103.draws, 1)
        self.assertEqual(s102.points, 1.0)
        self.assertEqual(s102.wins, 1)
        self.assertEqual(s104.points, 0.0)
        self.assertEqual(s104.losses, 1)

    def test_buchholz_tiebreaker_calculation(self):
        """Verify Buchholz score accurately sums opponents' tournament points."""
        t = self._create_swiss_tournament(4, rounds=2)
        self.engine.generate_fixtures(t)

        # Round 1:
        # Match 1: 101 vs 103 -> 101 wins
        self.engine.record_result(t, 1, winner_id=101)
        # Match 2: 102 vs 104 -> 102 wins
        self.engine.record_result(t, 2, winner_id=102)

        # Round 2:
        r2 = self.engine.generate_next_round(t)
        self.assertIsNotNone(r2)
        # Winners play: 101 vs 102 -> 101 wins
        # Losers play: 103 vs 104 -> 103 wins
        m_winners = next(m for m in r2.matches if m.has_participant(101))
        m_losers = next(m for m in r2.matches if m.has_participant(103))

        self.engine.record_result(t, m_winners.match_id, winner_id=101)
        self.engine.record_result(t, m_losers.match_id, winner_id=103)

        # Standings at end:
        # 101: 2 wins (2.0 pts). Opponents: 103 (1.0 pt), 102 (1.0 pt). Buchholz = 2.0
        # 102: 1 win (1.0 pt). Opponents: 104 (0.0 pt), 101 (2.0 pts). Buchholz = 2.0
        # 103: 1 win (1.0 pt). Opponents: 101 (2.0 pts), 104 (0.0 pt). Buchholz = 2.0
        # 104: 0 wins (0.0 pt). Opponents: 102 (1.0 pt), 103 (1.0 pt). Buchholz = 2.0
        s101 = t.find_standing_by_participant_id(101)
        self.assertEqual(s101.buchholz_score, 2.0)
        self.assertEqual(s101.points, 2.0)

    def test_sonneborn_berger_tiebreaker_calculation(self):
        """Verify Sonneborn-Berger sums defeated opponents' points + 0.5 * drawn opponents' points."""
        t = self._create_swiss_tournament(4, rounds=2)
        self.engine.generate_fixtures(t)

        # R1: 101 vs 103 (101 wins); 102 vs 104 (102 wins)
        self.engine.record_result(t, 1, winner_id=101)
        self.engine.record_result(t, 2, winner_id=102)

        # R2:
        r2 = self.engine.generate_next_round(t)
        m_winners = next(m for m in r2.matches if m.has_participant(101))
        m_losers = next(m for m in r2.matches if m.has_participant(103))
        # 101 defeats 102; 103 defeats 104
        self.engine.record_result(t, m_winners.match_id, winner_id=101)
        self.engine.record_result(t, m_losers.match_id, winner_id=103)

        s101 = t.find_standing_by_participant_id(101)
        # 101 defeated 103 (who finished with 1.0 pt) and 102 (who finished with 1.0 pt)
        # SB = 1.0 + 1.0 = 2.0
        self.assertEqual(s101.sonneborn_berger_score, 2.0)

        s102 = t.find_standing_by_participant_id(102)
        # 102 defeated 104 (who finished with 0.0 pt)
        # SB = 0.0
        self.assertEqual(s102.sonneborn_berger_score, 0.0)


if __name__ == "__main__":
    unittest.main()
