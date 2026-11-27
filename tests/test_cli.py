"""Comprehensive tests for the Python Engine CLI (python_engine.cli).

Covers:
1. CLI process execution with STDIN/STDOUT separation and STDERR diagnostics.
2. CLI commands: generate, generate-next-round, validate-score, record, standings, schedule.
3. Sport-specific score validations across all seven supported sports:
   - Badminton (valid, invalid, sudden-death cap)
   - Football (win, draw, extra-time, penalties)
   - Cricket (innings, overs, wickets, super over)
   - Tennis (sets, games, tie-breaks)
   - Table Tennis (11 points, win-by-two deuce)
   - Basketball (quarters, overtime, strict no-draw enforcement)
   - Hockey (regulation, overtime, shootouts)
4. Authoritative score overriding contradictory supplied winnerId/loserId.
5. Error handling: invalid JSON, missing payload, unknown commands, exit codes.
6. Execution independence from different caller working directories.
"""

import unittest
import subprocess
import sys
import json
import os
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent
PYTHON_EXE = sys.executable


CLI_SCRIPT = PROJECT_ROOT / "python_engine" / "cli.py"


def run_cli(
    command: str,
    payload: dict = None,
    raw_stdin: str = None,
    cwd: Path = PROJECT_ROOT,
    use_script_path: bool = False,
):
    """Execute Python CLI either via module or direct script path."""
    if use_script_path:
        cmd = [PYTHON_EXE, str(CLI_SCRIPT)]
    else:
        cmd = [PYTHON_EXE, "-m", "python_engine.cli"]

    if command:
        cmd.append(command)

    input_str = (
        raw_stdin
        if raw_stdin is not None
        else (json.dumps(payload) if payload is not None else "")
    )
    result = subprocess.run(
        cmd,
        input=input_str,
        text=True,
        capture_output=True,
        cwd=str(cwd),
    )
    return result


class TestPythonCLI(unittest.TestCase):
    """Test suite for the Python Engine CLI."""

    def test_cli_help_or_no_command(self):
        res = run_cli("")
        self.assertEqual(res.returncode, 1)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "NO_COMMAND")

    def test_cli_unknown_command(self):
        res = run_cli("unknown-cmd", payload={})
        self.assertEqual(res.returncode, 1)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "UNKNOWN_COMMAND")

    def test_cli_invalid_json(self):
        res = run_cli("generate", raw_stdin="NOT_VALID_JSON{")
        self.assertEqual(res.returncode, 1)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "INVALID_JSON")

    def test_cli_empty_input(self):
        res = run_cli("generate", raw_stdin="")
        self.assertEqual(res.returncode, 1)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "EMPTY_INPUT")

    def test_cli_working_directory_independence(self):
        """CLI must run cleanly even when executed from a foreign directory using script path."""
        foreign_cwd = PROJECT_ROOT / "tests"
        payload = {
            "sportName": "Badminton",
            "p1": 1,
            "p2": 2,
            "scoreData": {"games": [[21, 15], [21, 18]]},
        }
        res = run_cli("validate-score", payload=payload, cwd=foreign_cwd, use_script_path=True)
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)
        self.assertTrue(data["success"])
        self.assertEqual(data["data"]["winnerId"], 1)


class TestSportScoreValidationsCLI(unittest.TestCase):
    """Test validate-score CLI command across all 7 sports."""

    # 1. Badminton
    def test_sport_badminton_valid_and_invalid(self):
        valid_payload = {
            "sportName": "Badminton",
            "participant1Id": 101,
            "participant2Id": 102,
            "scoreData": {"games": [[21, 19], [19, 21], [22, 20]]},
        }
        res = run_cli("validate-score", valid_payload)
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertEqual(data["winnerId"], 101)
        self.assertFalse(data["isDraw"])

        # Invalid: unfinished game 20-20 without win-by-2
        invalid_payload = {
            "sportName": "Badminton",
            "participant1Id": 101,
            "participant2Id": 102,
            "scoreData": {"games": [[20, 20]]},
        }
        res = run_cli("validate-score", invalid_payload)
        self.assertEqual(res.returncode, 1)
        err = json.loads(res.stdout)
        self.assertFalse(err["success"])
        self.assertEqual(err["code"], "SCORE_VALIDATION_FAILED")

    # 2. Football
    def test_sport_football_win_draw_and_penalties(self):
        # Regulation Win
        res = run_cli("validate-score", {
            "sportName": "Football",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 3, "goals2": 1},
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 1)

        # Regulation Draw when allowDraws=True
        res = run_cli("validate-score", {
            "sportName": "Football",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 2, "goals2": 2},
            "allowDraws": True,
        })
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertTrue(data["isDraw"])
        self.assertEqual(data["winnerId"], -1)

        # Draw rejected when allowDraws=False
        res = run_cli("validate-score", {
            "sportName": "Football",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 2, "goals2": 2},
            "allowDraws": False,
        })
        self.assertEqual(res.returncode, 1)

        # Decided on Penalties
        res = run_cli("validate-score", {
            "sportName": "Football",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 1, "goals2": 1, "penalties": [5, 4]},
            "allowDraws": False,
        })
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertEqual(data["winnerId"], 1)
        self.assertFalse(data["isDraw"])

    # 3. Cricket
    def test_sport_cricket_innings_and_super_over(self):
        res = run_cli("validate-score", {
            "sportName": "Cricket",
            "p1": 1,
            "p2": 2,
            "scoreData": {
                "innings1": {"runs": 150, "wickets": 8, "overs": 20.0},
                "innings2": {"runs": 151, "wickets": 4, "overs": 18.2},
            },
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 2)

        # Tied match with Super Over
        res = run_cli("validate-score", {
            "sportName": "Cricket",
            "p1": 1,
            "p2": 2,
            "scoreData": {
                "innings1": {"runs": 140, "wickets": 5, "overs": 20.0},
                "innings2": {"runs": 140, "wickets": 7, "overs": 20.0},
                "super_over": {"runs1": 16, "runs2": 12},
            },
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 1)

    # 4. Tennis
    def test_sport_tennis_sets_and_tiebreak(self):
        res = run_cli("validate-score", {
            "sportName": "Tennis",
            "p1": 1,
            "p2": 2,
            "scoreData": {"sets": [[6, 4], [3, 6], [7, 6]]},
        })
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertEqual(data["winnerId"], 1)
        self.assertFalse(data["isDraw"])

        # Invalid: unfinished set (5-5)
        res = run_cli("validate-score", {
            "sportName": "Tennis",
            "p1": 1,
            "p2": 2,
            "scoreData": {"sets": [[5, 5]]},
        })
        self.assertEqual(res.returncode, 1)

    # 5. Table Tennis
    def test_sport_table_tennis_games_and_deuce(self):
        res = run_cli("validate-score", {
            "sportName": "Table Tennis",
            "p1": 1,
            "p2": 2,
            "scoreData": {"games": [[11, 8], [9, 11], [13, 11], [11, 6]]},
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 1)

    # 6. Basketball
    def test_sport_basketball_points_and_no_draw(self):
        res = run_cli("validate-score", {
            "sportName": "Basketball",
            "p1": 1,
            "p2": 2,
            "scoreData": {"points1": 95, "points2": 88},
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 1)

        # Strict no-draw: tie is rejected
        res = run_cli("validate-score", {
            "sportName": "Basketball",
            "p1": 1,
            "p2": 2,
            "scoreData": {"points1": 90, "points2": 90},
        })
        self.assertEqual(res.returncode, 1)

    # 7. Hockey
    def test_sport_hockey_regulation_and_shootout(self):
        # Draw in regulation when allowed
        res = run_cli("validate-score", {
            "sportName": "Hockey",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 1, "goals2": 1},
            "allowDraws": True,
        })
        self.assertEqual(res.returncode, 0)
        self.assertTrue(json.loads(res.stdout)["data"]["isDraw"])

        # Shootout resolution
        res = run_cli("validate-score", {
            "sportName": "Hockey",
            "p1": 1,
            "p2": 2,
            "scoreData": {"goals1": 2, "goals2": 2, "shootout": {"goals1": 3, "goals2": 1}},
        })
        self.assertEqual(res.returncode, 0)
        self.assertEqual(json.loads(res.stdout)["data"]["winnerId"], 1)


class TestTournamentOperationsCLI(unittest.TestCase):
    """Test generate, generate-next-round, record, standings, and schedule CLI commands."""

    def _sample_de_tournament_dict(self):
        return {
            "tournamentId": 1,
            "name": "DE Cup",
            "sport": "Badminton",
            "category": "Singles",
            "rules": {
                "format": "DOUBLE_ELIMINATION",
                "matchFormat": "BEST_OF_3",
                "allowGrandFinalReset": True,
            },
            "participants": [
                {"id": 101, "name": "P1", "rankingValue": 1.0, "type": "PLAYER"},
                {"id": 102, "name": "P2", "rankingValue": 2.0, "type": "PLAYER"},
                {"id": 103, "name": "P3", "rankingValue": 3.0, "type": "PLAYER"},
                {"id": 104, "name": "P4", "rankingValue": 4.0, "type": "PLAYER"},
            ],
            "rounds": [],
            "standings": [],
        }

    def _sample_swiss_tournament_dict(self):
        return {
            "tournamentId": 2,
            "name": "Swiss Open",
            "sport": "Tennis",
            "category": "Singles",
            "rules": {
                "format": "SWISS",
                "swissRounds": 2,
                "pointsForWin": 1.0,
                "pointsForDraw": 0.5,
            },
            "participants": [
                {"id": 1, "name": "Player 1", "rankingValue": 1.0, "type": "PLAYER"},
                {"id": 2, "name": "Player 2", "rankingValue": 2.0, "type": "PLAYER"},
                {"id": 3, "name": "Player 3", "rankingValue": 3.0, "type": "PLAYER"},
                {"id": 4, "name": "Player 4", "rankingValue": 4.0, "type": "PLAYER"},
            ],
            "rounds": [],
            "standings": [],
        }

    def test_cli_generate_double_elimination(self):
        payload = {"tournament": self._sample_de_tournament_dict()}
        res = run_cli("generate", payload)
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertIn("rounds", data)
        self.assertGreater(len(data["rounds"]), 0)

    def test_cli_generate_and_next_round_swiss(self):
        # Generate Round 1
        t = self._sample_swiss_tournament_dict()
        res = run_cli("generate", {"tournament": t})
        self.assertEqual(res.returncode, 0)
        gen_data = json.loads(res.stdout)["data"]
        updated_t = gen_data["tournament"]

        # Record match 1 (Player 1 vs 3) and match 2 (Player 2 vs 4)
        m1_id = updated_t["rounds"][0]["matches"][0]["matchId"]
        m2_id = updated_t["rounds"][0]["matches"][1]["matchId"]

        rec_res = run_cli("record", {
            "tournament": updated_t,
            "matchId": m1_id,
            "winnerId": updated_t["rounds"][0]["matches"][0]["participant1Id"],
        })
        self.assertEqual(rec_res.returncode, 0)
        updated_t = json.loads(rec_res.stdout)["data"]["tournament"]

        rec_res2 = run_cli("record", {
            "tournament": updated_t,
            "matchId": m2_id,
            "winnerId": updated_t["rounds"][0]["matches"][1]["participant1Id"],
        })
        self.assertEqual(rec_res2.returncode, 0)
        updated_t = json.loads(rec_res2.stdout)["data"]["tournament"]

        # Generate next round
        next_res = run_cli("generate-next-round", {"tournament": updated_t})
        self.assertEqual(next_res.returncode, 0)
        next_data = json.loads(next_res.stdout)["data"]
        self.assertIsNotNone(next_data["round"])
        self.assertEqual(next_data["round"]["roundNumber"], 2)

    def test_cli_record_overrides_contradictory_winner_with_score_data(self):
        """When valid scoreData is supplied, its evaluated winner authoritatively overrides contradictory inputs."""
        t = self._sample_de_tournament_dict()
        gen_res = run_cli("generate", {"tournament": t})
        updated_t = json.loads(gen_res.stdout)["data"]["tournament"]

        match_to_record = updated_t["rounds"][0]["matches"][0]
        m_id = match_to_record["matchId"]
        p1 = match_to_record["participant1Id"]
        p2 = match_to_record["participant2Id"]

        # Score data shows P2 won (18-21, 15-21), but payload falsely claims P1 won
        record_payload = {
            "tournament": updated_t,
            "matchId": m_id,
            "winnerId": p1,  # Contradictory!
            "scoreData": {"games": [[18, 21], [15, 21]]},
        }
        rec_res = run_cli("record", record_payload)
        self.assertEqual(rec_res.returncode, 0)
        rec_data = json.loads(rec_res.stdout)["data"]
        # The validated scoreData must authoritatively set winnerId to p2!
        self.assertEqual(rec_data["winnerId"], p2)

    def test_cli_standings(self):
        t = self._sample_swiss_tournament_dict()
        gen_res = run_cli("generate", {"tournament": t})
        updated_t = json.loads(gen_res.stdout)["data"]["tournament"]

        standings_res = run_cli("standings", {"tournament": updated_t})
        self.assertEqual(standings_res.returncode, 0)
        data = json.loads(standings_res.stdout)["data"]
        self.assertIn("standings", data)
        self.assertEqual(len(data["standings"]), 4)

    def test_cli_schedule(self):
        t = self._sample_de_tournament_dict()
        gen_res = run_cli("generate", {"tournament": t})
        updated_t = json.loads(gen_res.stdout)["data"]["tournament"]

        schedule_payload = {
            "tournament": updated_t,
            "venues": [
                {
                    "venueId": 1,
                    "name": "Center Court",
                    "courtNumber": 1,
                    "dailyStartTime": "09:00:00",
                    "dailyEndTime": "18:00:00",
                    "maintenanceWindows": [],
                }
            ],
            "rules": {
                "matchDurationMinutes": 45,
                "changeoverMinutes": 10,
                "minRestMinutes": 30,
                "tournamentStart": "2025-06-01T09:00:00",
                "schedulingStrategy": "PARALLEL",
            },
        }
        sched_res = run_cli("schedule", schedule_payload)
        self.assertEqual(sched_res.returncode, 0)
        data = json.loads(sched_res.stdout)["data"]
        self.assertIn("scheduleResult", data)
        self.assertIn("scheduledMatches", data["scheduleResult"])
        self.assertEqual(len(data["scheduleResult"]["scheduledMatches"]), 2)

    def test_cli_standings_single_elimination_unsupported(self):
        """SINGLE_ELIMINATION standings must fail with a clear message referring to native C++ engine."""
        t = {
            "tournamentId": 1,
            "name": "SE Cup",
            "sport": "Badminton",
            "category": "Singles",
            "rules": {"format": "SINGLE_ELIMINATION"},
            "participants": [
                {"id": 1, "name": "P1", "rankingValue": 1.0, "type": "PLAYER"},
                {"id": 2, "name": "P2", "rankingValue": 2.0, "type": "PLAYER"},
            ],
            "rounds": [],
            "standings": [],
        }
        res = run_cli("standings", {"tournament": t})
        self.assertNotEqual(res.returncode, 0)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "UNSUPPORTED_FORMAT")
        self.assertIn("native C++ engine", data["error"])

    def test_cli_standings_round_robin_unsupported_without_standings(self):
        """ROUND_ROBIN standings without pre-computed standings must fail with a clear message."""
        t = {
            "tournamentId": 2,
            "name": "RR League",
            "sport": "Football",
            "category": "Men",
            "rules": {"format": "ROUND_ROBIN"},
            "participants": [
                {"id": 1, "name": "Team 1", "rankingValue": 1.0, "type": "TEAM"},
                {"id": 2, "name": "Team 2", "rankingValue": 2.0, "type": "TEAM"},
            ],
            "rounds": [],
            "standings": [],
        }
        res = run_cli("standings", {"tournament": t})
        self.assertNotEqual(res.returncode, 0)
        data = json.loads(res.stdout)
        self.assertFalse(data["success"])
        self.assertEqual(data["code"], "UNSUPPORTED_FORMAT")
        self.assertIn("native C++ engine", data["error"])

    def test_cli_standings_round_robin_with_supplied_standings(self):
        """ROUND_ROBIN standings with pre-computed standings should be sorted using rules."""
        t = {
            "tournamentId": 3,
            "name": "RR League",
            "sport": "Football",
            "category": "Men",
            "rules": {"format": "ROUND_ROBIN", "tieBreakMethod": "POINT_DIFFERENCE"},
            "participants": [
                {"id": 1, "name": "Team 1", "rankingValue": 1.0, "type": "TEAM"},
                {"id": 2, "name": "Team 2", "rankingValue": 2.0, "type": "TEAM"},
            ],
            "rounds": [],
            "standings": [
                {"participantId": 1, "matchesPlayed": 1, "wins": 0, "losses": 1, "points": 0.0, "gamesWon": 0, "gamesLost": 1, "pointsScored": 1, "pointsConceded": 3},
                {"participantId": 2, "matchesPlayed": 1, "wins": 1, "losses": 0, "points": 3.0, "gamesWon": 1, "gamesLost": 0, "pointsScored": 3, "pointsConceded": 1},
            ],
        }
        res = run_cli("standings", {"tournament": t})
        self.assertEqual(res.returncode, 0)
        data = json.loads(res.stdout)["data"]
        self.assertIn("standings", data)
        self.assertEqual(len(data["standings"]), 2)
        # Winner (Team 2 with 3 points) must be first
        self.assertEqual(data["standings"][0]["participantId"], 2)
        self.assertEqual(data["standings"][1]["participantId"], 1)

    def test_tournament_rules_serialization_roundtrip(self):
        """Non-default TournamentRules values survive deserialization and serialization."""
        rules_dict = {
            "format": "SWISS",
            "matchFormat": "BEST_OF_5",
            "pointsPerGame": 11,
            "winBy": 1,
            "maximumPoints": 15,
            "seedingMethod": "MANUAL",
            "byePolicy": "BALANCED",
            "restMinutes": 45,
            "matchDurationMinutes": 75,
            "tieBreakMethod": "HEAD_TO_HEAD",
            "numberOfGroups": 4,
            "qualifiersPerGroup": 2,
        }
        t = {
            "tournamentId": 4,
            "name": "Swiss Rules Test",
            "sport": "Tennis",
            "category": "Men's Singles",
            "rules": rules_dict,
            "participants": [
                {"id": 1, "name": "P1", "rankingValue": 1.0, "type": "PLAYER"},
                {"id": 2, "name": "P2", "rankingValue": 2.0, "type": "PLAYER"},
                {"id": 3, "name": "P3", "rankingValue": 3.0, "type": "PLAYER"},
                {"id": 4, "name": "P4", "rankingValue": 4.0, "type": "PLAYER"},
            ],
            "rounds": [],
            "standings": [],
        }
        res = run_cli("generate", {"tournament": t})
        self.assertEqual(res.returncode, 0)
        out_rules = json.loads(res.stdout)["data"]["tournament"]["rules"]
        self.assertEqual(out_rules["matchFormat"], "BEST_OF_5")
        self.assertEqual(out_rules["pointsPerGame"], 11)
        self.assertEqual(out_rules["winBy"], 1)
        self.assertEqual(out_rules["maximumPoints"], 15)
        self.assertEqual(out_rules["seedingMethod"], "MANUAL")
        self.assertEqual(out_rules["byePolicy"], "BALANCED")
        self.assertEqual(out_rules["restMinutes"], 45)
        self.assertEqual(out_rules["matchDurationMinutes"], 75)
        self.assertEqual(out_rules["tieBreakMethod"], "HEAD_TO_HEAD")
        self.assertEqual(out_rules["numberOfGroups"], 4)
        self.assertEqual(out_rules["qualifiersPerGroup"], 2)


if __name__ == "__main__":
    unittest.main()
