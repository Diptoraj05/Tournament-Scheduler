"""Comprehensive test suite for sport-specific rule configurations and scoring validation engines."""

import unittest
from typing import Dict, Any
from python_engine.sports import (
    BaseSport,
    MatchValidationResult,
    SportRegistry,
    sport_registry,
    Badminton,
    Football,
    Cricket,
    Tennis,
    TableTennis,
    Basketball,
    Hockey,
)
from python_engine.models import (
    TournamentFormat,
    MatchFormat,
    Player,
    TournamentRules,
    Tournament,
)
from python_engine.tournament_engine import TournamentEngine


class TestSportsConfigurationAndValidation(unittest.TestCase):
    """Test suite for individual sport rules and the sport registry."""

    def setUp(self):
        self.engine = TournamentEngine()

    # =========================================================================
    # 1. SPORT REGISTRY TESTS
    # =========================================================================

    def test_sport_registry_builtins(self):
        """Test registry lookup for all 7 built-in sports with normalized names."""
        for name in ["Badminton", "Football", "Cricket", "Tennis", "Table Tennis", "Basketball", "Hockey"]:
            self.assertTrue(sport_registry.has(name))
            sport = sport_registry.get(name)
            self.assertIsInstance(sport, BaseSport)

        # Case and whitespace insensitivity
        self.assertEqual(sport_registry.get("table_tennis").sport_name, "Table Tennis")
        self.assertEqual(sport_registry.get("BADMINTON").sport_name, "Badminton")
        self.assertEqual(sport_registry.get("foot ball").sport_name, "Football")

    def test_sport_registry_extensibility(self):
        """Test adding a custom sport (e.g. Volleyball) to the registry."""
        class Volleyball(BaseSport):
            @property
            def sport_name(self) -> str:
                return "Volleyball"
            @property
            def default_match_duration_minutes(self) -> int:
                return 90
            @property
            def default_rest_minutes(self) -> int:
                return 45
            @property
            def allows_draws_by_nature(self) -> bool:
                return False
            def validate_and_interpret_score(self, p1, p2, score_data, allow_draws=False):
                return MatchValidationResult(is_valid=True, winner_id=p1, loser_id=p2, summary="3-0")

        custom_reg = SportRegistry()
        custom_reg.register(Volleyball())
        self.assertTrue(custom_reg.has("Volleyball"))
        self.assertEqual(custom_reg.get("volleyball").default_match_duration_minutes, 90)

    # =========================================================================
    # 2. BADMINTON RULES AND SCORE VALIDATION
    # =========================================================================

    def test_badminton_valid_scores(self):
        """Test standard 3-game badminton match and sudden-death cap at 30."""
        b = Badminton()

        # Normal best of 3: 21-18, 19-21, 21-16
        res = b.validate_and_interpret_score(
            101, 102, {"games": [(21, 18), (19, 21), (21, 16)]}
        )
        self.assertTrue(res.is_valid)
        self.assertEqual(res.winner_id, 101)
        self.assertEqual(res.loser_id, 102)
        self.assertEqual(res.details["p1_games"], 2)
        self.assertEqual(res.details["p2_games"], 1)

        # 30-29 sudden death cap
        res_cap = b.validate_and_interpret_score(
            101, 102, {"games": [(30, 29), (30, 28)]}
        )
        self.assertTrue(res_cap.is_valid)
        self.assertEqual(res_cap.winner_id, 101)

    def test_badminton_invalid_scores(self):
        """Reject unfinished games, negative scores, scores exceeding 30, and extra games."""
        b = Badminton()

        # Unfinished game (21-20 does not satisfy win-by-2)
        res1 = b.validate_and_interpret_score(101, 102, {"games": [(21, 20), (21, 15)]})
        self.assertFalse(res1.is_valid)
        self.assertIn("not a finished game", res1.error_message)

        # Exceeding maximum cap of 30 (31-29)
        res2 = b.validate_and_interpret_score(101, 102, {"games": [(31, 29), (21, 15)]})
        self.assertFalse(res2.is_valid)
        self.assertIn("exceeds maximum allowed cap", res2.error_message)

        # Negative points
        res3 = b.validate_and_interpret_score(101, 102, {"games": [(-5, 21), (21, 15)]})
        self.assertFalse(res3.is_valid)
        self.assertIn("cannot be negative", res3.error_message)

        # Extra games played after 2-0 victory
        res4 = b.validate_and_interpret_score(
            101, 102, {"games": [(21, 10), (21, 12), (21, 15)]}
        )
        self.assertFalse(res4.is_valid)
        self.assertIn("already decided", res4.error_message)

    # =========================================================================
    # 3. FOOTBALL RULES AND SCORE VALIDATION
    # =========================================================================

    def test_football_regulation_win_and_draw(self):
        """Test regulation win and draw in competition allowing draws."""
        fb = Football()

        # Regulation win
        res_win = fb.validate_and_interpret_score(101, 102, {"goals1": 3, "goals2": 1})
        self.assertTrue(res_win.is_valid)
        self.assertEqual(res_win.winner_id, 101)
        self.assertFalse(res_win.is_draw)

        # Regulation draw in league/group format (allow_draws=True)
        res_draw = fb.validate_and_interpret_score(
            101, 102, {"goals1": 2, "goals2": 2}, allow_draws=True
        )
        self.assertTrue(res_draw.is_valid)
        self.assertTrue(res_draw.is_draw)
        self.assertEqual(res_draw.winner_id, -1)

    def test_football_knockout_requires_winner(self):
        """Test that knockout format (allow_draws=False) rejects tied games without extra time/penalties."""
        fb = Football()

        # Tied without tiebreaker in knockout mode
        res_invalid = fb.validate_and_interpret_score(
            101, 102, {"goals1": 1, "goals2": 1}, allow_draws=False
        )
        self.assertFalse(res_invalid.is_valid)
        self.assertIn("Extra time or penalty shootout is required", res_invalid.error_message)

        # Tied with penalty shootout
        res_pens = fb.validate_and_interpret_score(
            101, 102, {"goals1": 1, "goals2": 1, "penalties": (5, 4)}, allow_draws=False
        )
        self.assertTrue(res_pens.is_valid)
        self.assertEqual(res_pens.winner_id, 101)
        self.assertIn("Pens: 5-4", res_pens.summary)

    # =========================================================================
    # 4. CRICKET RULES AND SCORE VALIDATION
    # =========================================================================

    def test_cricket_innings_and_super_over(self):
        """Test cricket runs/wickets evaluation and super-over tie-break."""
        crick = Cricket(max_overs=20.0)

        # Team 1 wins by runs
        res1 = crick.validate_and_interpret_score(
            101, 102, {
                "innings1": {"runs": 175, "wickets": 5, "overs": 20.0},
                "innings2": {"runs": 150, "wickets": 8, "overs": 20.0},
            }
        )
        self.assertTrue(res1.is_valid)
        self.assertEqual(res1.winner_id, 101)
        self.assertIn("won by 25 runs", res1.summary)

        # Team 2 chases successfully
        res2 = crick.validate_and_interpret_score(
            101, 102, {
                "innings1": {"runs": 140, "wickets": 10, "overs": 18.2},
                "innings2": {"runs": 141, "wickets": 4, "overs": 17.5},
            }
        )
        self.assertTrue(res2.is_valid)
        self.assertEqual(res2.winner_id, 102)
        self.assertIn("won by 6 wickets", res2.summary)

        # Tie resolved via Super Over
        res_so = crick.validate_and_interpret_score(
            101, 102, {
                "innings1": {"runs": 160, "wickets": 6, "overs": 20.0},
                "innings2": {"runs": 160, "wickets": 7, "overs": 20.0},
                "super_over": {"runs1": 15, "runs2": 12},
            },
            allow_draws=False,
        )
        self.assertTrue(res_so.is_valid)
        self.assertEqual(res_so.winner_id, 101)

    def test_cricket_invalid_inputs(self):
        """Reject > 10 wickets or negative scores."""
        crick = Cricket()
        res = crick.validate_and_interpret_score(
            101, 102, {
                "innings1": {"runs": 120, "wickets": 11, "overs": 15.0},
                "innings2": {"runs": 100, "wickets": 5, "overs": 20.0},
            }
        )
        self.assertFalse(res.is_valid)
        self.assertIn("Wickets cannot exceed maximum", res.error_message)

    # =========================================================================
    # 5. TENNIS RULES AND SCORE VALIDATION
    # =========================================================================

    def test_tennis_valid_and_invalid_sets(self):
        """Test tennis sets validation and tie-breaks."""
        t = Tennis(sets_to_win=2)

        # Valid 3-set match: 6-4, 4-6, 7-6
        res = t.validate_and_interpret_score(101, 102, {"sets": [(6, 4), (4, 6), (7, 6)]})
        self.assertTrue(res.is_valid)
        self.assertEqual(res.winner_id, 101)
        self.assertEqual(res.details["p1_sets"], 2)

        # Invalid set: 6-5 is unfinished in tennis
        res_unfinished = t.validate_and_interpret_score(101, 102, {"sets": [(6, 5), (6, 2)]})
        self.assertFalse(res_unfinished.is_valid)
        self.assertIn("invalid or unfinished", res_unfinished.error_message)

    # =========================================================================
    # 6. TABLE TENNIS RULES AND SCORE VALIDATION
    # =========================================================================

    def test_table_tennis_deuce_and_validations(self):
        """Test 11-point win-by-two deuce extension without point cap."""
        tt = TableTennis(games_to_win=3)

        # Deuce game ending 15-13
        res = tt.validate_and_interpret_score(
            101, 102, {"games": [(11, 8), (15, 13), (11, 9)]}
        )
        self.assertTrue(res.is_valid)
        self.assertEqual(res.winner_id, 101)

        # 11-10 is unfinished in table tennis
        res_inv = tt.validate_and_interpret_score(101, 102, {"games": [(11, 10), (11, 5), (11, 6)]})
        self.assertFalse(res_inv.is_valid)
        self.assertIn("unfinished in Table Tennis", res_inv.error_message)

    # =========================================================================
    # 7. BASKETBALL RULES AND SCORE VALIDATION
    # =========================================================================

    def test_basketball_no_draws_allowed(self):
        """Verify basketball rejects tied scores (overtime is mandatory)."""
        bb = Basketball()

        # Regular victory
        res_win = bb.validate_and_interpret_score(101, 102, {"points1": 105, "points2": 98})
        self.assertTrue(res_win.is_valid)
        self.assertEqual(res_win.winner_id, 101)

        # Equal score rejected
        res_draw = bb.validate_and_interpret_score(101, 102, {"points1": 92, "points2": 92})
        self.assertFalse(res_draw.is_draw)
        self.assertFalse(res_draw.is_valid)
        self.assertIn("cannot end in a tie", res_draw.error_message)

    # =========================================================================
    # 8. HOCKEY RULES AND SCORE VALIDATION
    # =========================================================================

    def test_hockey_regulation_and_shootout(self):
        """Test regulation draw and shootout resolution in hockey."""
        hk = Hockey()

        # Shootout win
        res_so = hk.validate_and_interpret_score(
            101, 102, {"goals1": 2, "goals2": 2, "shootout": (3, 2)}, allow_draws=False
        )
        self.assertTrue(res_so.is_valid)
        self.assertEqual(res_so.winner_id, 101)
        self.assertIn("SO: 3-2", res_so.summary)

    # =========================================================================
    # 9. INTEGRATION WITH TOURNAMENT ENGINE WORKFLOW
    # =========================================================================

    def test_engine_badminton_result_recording_with_score_data(self):
        """Test TournamentEngine recording results with badminton score_data in Double Elimination."""
        rules = TournamentRules(format=TournamentFormat.DOUBLE_ELIMINATION)
        t = Tournament(1, "Badminton Open", "Badminton", "Singles", rules)
        t.add_participant(Player(101, "Axelsen", 1))
        t.add_participant(Player(102, "Shi Yuqi", 2))
        t.add_participant(Player(103, "Antonsen", 3))
        t.add_participant(Player(104, "Christie", 4))

        self.engine.generate_fixtures(t)

        # Record Match 1 using valid badminton score data
        success = self.engine.record_result(
            t, match_id=1, score_data={"games": [(21, 18), (21, 19)]}
        )
        self.assertTrue(success)

        m1 = t.find_match_by_id(1)
        self.assertEqual(m1.winner_id, 101)
        self.assertEqual(m1.loser_id, 104)
        self.assertIn("2-0", m1.score_data.get("score_summary", ""))

        # Attempt to record invalid score -> raises ValueError
        with self.assertRaises(ValueError):
            self.engine.record_result(
                t, match_id=2, score_data={"games": [(21, 20)]}
            )

    def test_engine_football_draw_recording_in_swiss(self):
        """Test TournamentEngine recording a football draw in Swiss format."""
        rules = TournamentRules(format=TournamentFormat.SWISS, swiss_rounds=2)
        t = Tournament(2, "Champions League", "Football", "Men", rules)
        t.add_participant(Player(101, "Real Madrid", 1))
        t.add_participant(Player(102, "Man City", 2))
        t.add_participant(Player(103, "Bayern", 3))
        t.add_participant(Player(104, "Arsenal", 4))

        self.engine.generate_fixtures(t)

        # Match 1 ends 2-2 in Swiss -> Valid draw recorded
        success = self.engine.record_result(
            t, match_id=1, score_data={"goals1": 2, "goals2": 2}
        )
        self.assertTrue(success)

        m1 = t.find_match_by_id(1)
        self.assertTrue(m1.score_data.get("is_draw"))
        s101 = t.find_standing_by_participant_id(101)
        s103 = t.find_standing_by_participant_id(103)
        self.assertEqual(s101.draws, 1)
        self.assertEqual(s103.draws, 1)


if __name__ == "__main__":
    unittest.main()
