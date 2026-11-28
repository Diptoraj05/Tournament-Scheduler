"""Comprehensive unit and CLI tests for Phase 8: Group Stage + Knockout format."""

import json
import subprocess
import sys
import unittest
from pathlib import Path

from python_engine.models import (
    Tournament,
    TournamentRules,
    Player,
    TournamentFormat,
    TieBreakMethod,
    MatchStatus,
    TournamentStatus,
)
from python_engine.tournament_engine import TournamentEngine
from python_engine.formats.group_knockout import GroupKnockout

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _make_players(count: int, start_id: int = 101) -> list[Player]:
    return [
        Player(start_id + i, f"Team {i + 1}", ranking=i + 1, rating=1000.0 - i * 50)
        for i in range(count)
    ]


class TestGroupKnockout(unittest.TestCase):
    def setUp(self):
        self.engine = TournamentEngine()
        self.gk = GroupKnockout()

    def _run_cli(self, command: str, payload: dict) -> dict:
        proc = subprocess.run(
            [sys.executable, "-m", "python_engine.cli", command],
            input=json.dumps(payload),
            text=True,
            capture_output=True,
            cwd=str(PROJECT_ROOT),
            timeout=15,
        )
        return json.loads(proc.stdout)

    def test_4_teams_2_groups_1_qualifier(self):
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=1,
        )
        t = Tournament(1, "4-Team GK", "Badminton", "Singles", rules)
        for p in _make_players(4):
            t.add_participant(p)

        self.engine.generate_fixtures(t)
        self.assertEqual(len(t.groups), 2)
        self.assertEqual(len(t.groups[0].participants), 2)
        self.assertEqual(len(t.groups[1].participants), 2)

        # Play group matches
        for g in t.groups:
            for r in g.rounds:
                for m in r.matches:
                    self.assertTrue(
                        self.engine.record_result(t, m.match_id, winner_id=min(m.participant1_id, m.participant2_id))
                    )

        # Knockout Final should be auto-generated
        self.assertEqual(len(t.rounds), 1)
        final_match = t.rounds[0].matches[0]
        self.assertTrue(self.engine.record_result(t, final_match.match_id, winner_id=final_match.participant1_id))
        self.assertEqual(t.status, TournamentStatus.COMPLETED)
        self.assertEqual(self.gk.get_winner_id(t), final_match.participant1_id)

    def test_6_teams_2_groups_odd_sized_groups(self):
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=2,
        )
        t = Tournament(2, "6-Team GK", "Badminton", "Singles", rules)
        for p in _make_players(6):
            t.add_participant(p)

        self.engine.generate_fixtures(t)
        self.assertEqual(len(t.groups), 2)
        for g in t.groups:
            self.assertEqual(len(g.participants), 3)
            # 3 teams -> 3 rounds, 2 slots per round (1 real + 1 BYE)
            self.assertEqual(len(g.rounds), 3)
            real_matches = [
                m for r in g.rounds for m in r.matches
                if m.participant1_id != -1 and m.participant2_id != -1
            ]
            self.assertEqual(len(real_matches), 3)
            pairs = {tuple(sorted((m.participant1_id, m.participant2_id))) for m in real_matches}
            self.assertEqual(len(pairs), 3)

        for g in t.groups:
            for r in g.rounds:
                for m in r.matches:
                    if m.status != MatchStatus.COMPLETED:
                        self.engine.record_result(t, m.match_id, winner_id=m.participant1_id)

        self.assertEqual(len(t.rounds), 2)  # SF + Final (4 qualifiers)

    def test_8_teams_2_groups_cross_seeding_and_progression(self):
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=2,
        )
        t = Tournament(3, "8-Team GK", "Badminton", "Singles", rules)
        for p in _make_players(8):
            t.add_participant(p)

        self.engine.generate_fixtures(t)
        for g in t.groups:
            for r in g.rounds:
                for m in r.matches:
                    self.engine.record_result(t, m.match_id, winner_id=min(m.participant1_id, m.participant2_id))

        self.assertEqual(len(t.rounds), 2)
        sf1, sf2 = t.rounds[0].matches
        a1 = t.groups[0].standings[0].participant_id
        a2 = t.groups[0].standings[1].participant_id
        b1 = t.groups[1].standings[0].participant_id
        b2 = t.groups[1].standings[1].participant_id
        self.assertEqual((sf1.participant1_id, sf1.participant2_id), (a1, b2))
        self.assertEqual((sf2.participant1_id, sf2.participant2_id), (b1, a2))

        self.engine.record_result(t, sf1.match_id, winner_id=a1)
        self.engine.record_result(t, sf2.match_id, winner_id=b1)
        final_m = t.rounds[1].matches[0]
        self.assertEqual((final_m.participant1_id, final_m.participant2_id), (a1, b1))
        self.engine.record_result(t, final_m.match_id, winner_id=b1)
        self.assertEqual(self.gk.get_winner_id(t), b1)
        self.assertEqual(t.status, TournamentStatus.COMPLETED)

    def test_12_teams_3_groups_and_16_teams_4_groups(self):
        # 12 teams, 3 groups, 2 qualifiers -> 6 qualifiers -> 8-slot bracket with 2 BYEs
        rules12 = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=3,
            qualifiers_per_group=2,
        )
        t12 = Tournament(4, "12-Team GK", "Football", "League", rules12)
        for p in _make_players(12):
            t12.add_participant(p)
        self.engine.generate_fixtures(t12)
        for g in t12.groups:
            self.assertEqual(len(g.participants), 4)
            for r in g.rounds:
                for m in r.matches:
                    self.engine.record_result(t12, m.match_id, winner_id=min(m.participant1_id, m.participant2_id))

        # Verify no same-group Round 1 rematches
        group_of = {p.id: idx for idx, g in enumerate(t12.groups) for p in g.participants}
        for m in t12.rounds[0].matches:
            if m.participant1_id != -1 and m.participant2_id != -1:
                self.assertNotEqual(group_of[m.participant1_id], group_of[m.participant2_id])

        # 16 teams, 4 groups, 2 qualifiers -> 8 qualifiers -> QF, SF, Final
        rules16 = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=4,
            qualifiers_per_group=2,
        )
        t16 = Tournament(5, "16-Team GK", "Badminton", "Singles", rules16)
        for p in _make_players(16):
            t16.add_participant(p)
        self.engine.generate_fixtures(t16)
        for g in t16.groups:
            for r in g.rounds:
                for m in r.matches:
                    self.engine.record_result(t16, m.match_id, winner_id=min(m.participant1_id, m.participant2_id))
        self.assertEqual(len(t16.rounds), 3)
        self.assertEqual(len(t16.rounds[0].matches), 4)

    def test_uneven_groups_and_invalid_configs(self):
        # 7 teams in 2 groups -> 3 and 4
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=2,
        )
        t = Tournament(6, "7-Team Uneven", "Badminton", "Singles", rules)
        for p in _make_players(7):
            t.add_participant(p)
        self.engine.generate_fixtures(t)
        sizes = sorted(len(g.participants) for g in t.groups)
        self.assertEqual(sizes, [3, 4])

        # Invalid: 0 groups
        bad_rules = TournamentRules(format=TournamentFormat.GROUP_KNOCKOUT, number_of_groups=0, qualifiers_per_group=2)
        bad_t = Tournament(7, "Bad", "Badminton", "Singles", bad_rules)
        for p in _make_players(4):
            bad_t.add_participant(p)
        with self.assertRaises(ValueError):
            self.engine.generate_fixtures(bad_t)

        # Invalid: qualifiers > min group size
        bad_rules2 = TournamentRules(format=TournamentFormat.GROUP_KNOCKOUT, number_of_groups=2, qualifiers_per_group=3)
        bad_t2 = Tournament(8, "Bad2", "Badminton", "Singles", bad_rules2)
        for p in _make_players(5):
            bad_t2.add_participant(p)
        with self.assertRaises(ValueError):
            self.engine.generate_fixtures(bad_t2)

    def test_football_draws_tiebreaker_and_invalid_scores(self):
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=1,
            tie_break_method=TieBreakMethod.POINT_DIFFERENCE,
            points_for_win=3.0,
            points_for_draw=1.0,
        )
        t = Tournament(9, "Football GK", "Football", "Cup", rules)
        for p in _make_players(4):
            t.add_participant(p)
        self.engine.generate_fixtures(t)

        m_a = t.groups[0].rounds[0].matches[0]
        # Draw in Football group stage is valid
        ok = self.engine.record_result(
            t, m_a.match_id, score_data={"goals1": 1, "goals2": 1}
        )
        self.assertTrue(ok)
        self.assertEqual(t.groups[0].standings[0].draws, 1)
        self.assertEqual(t.groups[0].standings[0].points, 1.0)

        # Complete Group B with a win
        m_b = t.groups[1].rounds[0].matches[0]
        self.engine.record_result(
            t, m_b.match_id, score_data={"goals1": 2, "goals2": 0}
        )

        # Knockout Final should disallow regulation draws
        final_m = t.rounds[0].matches[0]
        with self.assertRaises(ValueError):
            self.engine.record_result(
                t, final_m.match_id, score_data={"goals1": 1, "goals2": 1}
            )

        # Valid knockout winner
        self.assertTrue(
            self.engine.record_result(
                t, final_m.match_id, score_data={"goals1": 3, "goals2": 1}
            )
        )
        self.assertEqual(self.gk.get_winner_id(t), final_m.participant1_id)

    def test_cli_group_knockout_workflow(self):
        rules = TournamentRules(
            format=TournamentFormat.GROUP_KNOCKOUT,
            number_of_groups=2,
            qualifiers_per_group=1,
        )
        t = Tournament(10, "CLI GK", "Badminton", "Singles", rules)
        for p in _make_players(4):
            t.add_participant(p)

        gen_resp = self._run_cli("generate", {"tournament": t.to_dict()})
        self.assertTrue(gen_resp["success"])
        t_dict = gen_resp["data"]["tournament"]
        self.assertEqual(len(t_dict["groups"]), 2)

        # Record both group matches via CLI
        for g in t_dict["groups"]:
            m = g["rounds"][0]["matches"][0]
            rec_resp = self._run_cli("record", {
                "tournament": t_dict,
                "matchId": m["matchId"],
                "winnerId": m["participant1Id"],
                "loserId": m["participant2Id"],
            })
            self.assertTrue(rec_resp["success"])
            t_dict = rec_resp["data"]["tournament"]

        # Knockout Final should now exist in t_dict["rounds"]
        self.assertEqual(len(t_dict["rounds"]), 1)
        standings_resp = self._run_cli("standings", {"tournament": t_dict})
        self.assertTrue(standings_resp["success"])


if __name__ == "__main__":
    unittest.main()
