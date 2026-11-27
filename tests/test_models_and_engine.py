"""Unit tests for Python data models, JSON serialization, and the generic Tournament Engine."""

import unittest
from python_engine.models import (
    ParticipantType,
    MatchStatus,
    TournamentFormat,
    MatchFormat,
    SeedingMethod,
    ByePolicy,
    TieBreakMethod,
    TournamentStatus,
    BracketType,
    Player,
    Team,
    Match,
    Round,
    Standing,
    Group,
    TournamentRules,
    Tournament,
)
from python_engine.formats.base_format import BaseFormat
from python_engine.tournament_engine import TournamentEngine
from python_engine.utils.serialization import (
    tournament_to_json,
    tournament_from_json,
    rounds_to_json,
    rounds_from_json,
    standings_to_json,
    standings_from_json,
)


class DummyFormat(BaseFormat):
    """Mock format for testing engine delegation."""

    def generate_fixtures(self, tournament: Tournament):
        r = Round(1, tournament.id, 1, "Round 1")
        m = Match(
            match_id=1,
            round_id=1,
            match_number=1,
            participant1_id=tournament.participants[0].id,
            participant2_id=tournament.participants[1].id,
        )
        r.add_match(m)
        return [r]

    def record_result(self, tournament: Tournament, match_id: int, winner_id: int, loser_id=None, **kwargs):
        m = tournament.find_match_by_id(match_id)
        if m is None:
            return False
        m.winner_id = winner_id
        m.loser_id = loser_id if loser_id is not None else m.get_opponent_of(winner_id)
        m.status = MatchStatus.COMPLETED
        return True

    def update_standings(self, tournament: Tournament):
        for r in tournament.rounds:
            for m in r.matches:
                if m.is_completed():
                    w_s = tournament.find_standing_by_participant_id(m.winner_id)
                    l_s = tournament.find_standing_by_participant_id(m.loser_id)
                    if w_s:
                        w_s.record_win(points=1.0, opponent_id=m.loser_id)
                    if l_s:
                        l_s.record_loss(opponent_id=m.winner_id)


class TestParticipantModels(unittest.TestCase):
    """Test Participant, Player, and Team domain models."""

    def test_player_properties_and_ranking_value(self):
        player = Player(id=101, name="Viktor Axelsen", ranking=1, rating=125000.0)
        self.assertEqual(player.id, 101)
        self.assertEqual(player.name, "Viktor Axelsen")
        self.assertEqual(player.type, ParticipantType.PLAYER)
        self.assertEqual(player.ranking, 1)
        self.assertEqual(player.rating, 125000.0)
        self.assertEqual(player.get_ranking_value(), 1.0)

        # Dictionary serialization
        d = player.to_dict()
        self.assertEqual(d["id"], 101)
        self.assertEqual(d["name"], "Viktor Axelsen")
        self.assertEqual(d["type"], "PLAYER")
        self.assertEqual(d["ranking"], 1)

        # Deserialization
        rebuilt = Player.from_dict(d)
        self.assertEqual(rebuilt.id, 101)
        self.assertEqual(rebuilt.ranking, 1)

    def test_team_properties(self):
        team = Team(id=201, name="Real Madrid", member_ids=[1, 2, 3, 4, 5])
        self.assertEqual(team.id, 201)
        self.assertEqual(team.name, "Real Madrid")
        self.assertEqual(team.type, ParticipantType.TEAM)
        self.assertEqual(team.member_ids, [1, 2, 3, 4, 5])
        self.assertEqual(team.get_ranking_value(), 0.0)

        d = team.to_dict()
        self.assertEqual(d["memberIds"], [1, 2, 3, 4, 5])
        rebuilt = Team.from_dict(d)
        self.assertEqual(rebuilt.member_ids, [1, 2, 3, 4, 5])


class TestMatchAndRoundModels(unittest.TestCase):
    """Test Match and Round progression models."""

    def test_match_creation_and_properties(self):
        match = Match(
            match_id=10,
            round_id=2,
            match_number=1,
            participant1_id=101,
            participant2_id=102,
            source_match1_id=1,
            source_match2_id=2,
            bracket_type=BracketType.WINNERS_BRACKET,
            winner_destination_match_id=20,
            loser_destination_match_id=25,
            loser_destination_slot=2,
        )
        self.assertEqual(match.match_id, 10)
        self.assertEqual(match.round_id, 2)
        self.assertEqual(match.match_number, 1)
        self.assertEqual(match.participant1_id, 101)
        self.assertEqual(match.participant2_id, 102)
        self.assertEqual(match.source_match1_id, 1)
        self.assertEqual(match.source_match2_id, 2)
        self.assertEqual(match.winner_destination_match_id, 20)
        self.assertEqual(match.loser_destination_match_id, 25)
        self.assertEqual(match.loser_destination_slot, 2)
        self.assertEqual(match.status, MatchStatus.PENDING)
        self.assertTrue(match.is_ready())
        self.assertFalse(match.is_completed())
        self.assertEqual(match.get_opponent_of(101), 102)
        self.assertEqual(match.get_opponent_of(102), 101)
        self.assertEqual(match.get_opponent_of(999), -1)

    def test_round_and_match_search(self):
        rnd = Round(round_id=1, tournament_id=1, round_number=1, round_name="Quarterfinals")
        m1 = Match(1, 1, 1, 101, 108)
        m2 = Match(2, 1, 2, 102, 107)
        rnd.add_match(m1)
        rnd.add_match(m2)

        self.assertEqual(len(rnd.matches), 2)
        found = rnd.find_match_by_id(2)
        self.assertIsNotNone(found)
        self.assertEqual(found.participant2_id, 107)
        self.assertIsNone(rnd.find_match_by_id(999))
        self.assertFalse(rnd.is_completed())

        m1.status = MatchStatus.COMPLETED
        m2.status = MatchStatus.COMPLETED
        self.assertTrue(rnd.is_completed())


class TestStandingModel(unittest.TestCase):
    """Test Standing calculations, differences, and head-to-head metrics."""

    def test_standing_updates(self):
        st = Standing(101)
        self.assertEqual(st.participant_id, 101)
        self.assertEqual(st.points, 0.0)

        # Record win
        st.record_win(points=3.0, opponent_id=102)
        st.add_games(won=2, lost=1)
        st.add_points(scored=58, conceded=45)

        self.assertEqual(st.matches_played, 1)
        self.assertEqual(st.wins, 1)
        self.assertEqual(st.losses, 0)
        self.assertEqual(st.points, 3.0)
        self.assertEqual(st.game_difference, 1)
        self.assertEqual(st.point_difference, 13)
        self.assertEqual(st.get_head_to_head_wins(102), 1)
        self.assertTrue(st.has_played_against(102))

        # Record loss
        st.record_loss(opponent_id=103)
        st.add_games(won=0, lost=2)
        st.add_points(scored=30, conceded=42)

        self.assertEqual(st.matches_played, 2)
        self.assertEqual(st.wins, 1)
        self.assertEqual(st.losses, 1)
        self.assertEqual(st.game_difference, -1)
        self.assertEqual(st.point_difference, 1)


class TestTournamentRulesAndAggregate(unittest.TestCase):
    """Test TournamentRules and Tournament aggregate root."""

    def test_rules_defaults(self):
        rules = TournamentRules()
        self.assertEqual(rules.format, TournamentFormat.SINGLE_ELIMINATION)
        self.assertEqual(rules.match_format, MatchFormat.BEST_OF_3)
        self.assertEqual(rules.points_per_game, 21)
        self.assertEqual(rules.win_by, 2)
        self.assertEqual(rules.maximum_points, 30)
        self.assertEqual(rules.seeding_method, SeedingMethod.RANKING)
        self.assertEqual(rules.bye_policy, ByePolicy.HIGHEST_SEEDS)
        self.assertEqual(rules.tie_break_method, TieBreakMethod.POINT_DIFFERENCE)
        self.assertTrue(rules.allow_grand_final_reset)

    def test_tournament_duplicate_participant_rejection(self):
        rules = TournamentRules()
        t = Tournament(1, "Badminton Cup", "Badminton", "Men Singles", rules)
        p1 = Player(101, "Alice", 1)
        p2 = Player(101, "Alice Clone", 2)

        t.add_participant(p1)
        with self.assertRaises(ValueError):
            t.add_participant(p2)

    def test_tournament_full_serialization_roundtrip(self):
        rules = TournamentRules(
            format=TournamentFormat.DOUBLE_ELIMINATION,
            match_format=MatchFormat.BEST_OF_3,
            points_per_game=21,
            win_by=2,
            maximum_points=30,
        )
        t = Tournament(1, "World Championship", "Badminton", "Men Singles", rules)
        p1 = Player(101, "Player 1", 1, 950.0)
        p2 = Player(102, "Player 2", 2, 900.0)
        t.add_participant(p1)
        t.add_participant(p2)

        r = Round(1, 1, 1, "Winners Round 1")
        m = Match(1, 1, 1, 101, 102, bracket_type=BracketType.WINNERS_BRACKET)
        r.add_match(m)
        t.add_round(r)

        # JSON round trip
        json_str = tournament_to_json(t)
        self.assertIn('"World Championship"', json_str)
        self.assertIn('"DOUBLE_ELIMINATION"', json_str)

        loaded = tournament_from_json(json_str)
        self.assertEqual(loaded.id, 1)
        self.assertEqual(loaded.name, "World Championship")
        self.assertEqual(loaded.rules.format, TournamentFormat.DOUBLE_ELIMINATION)
        self.assertEqual(len(loaded.participants), 2)
        self.assertEqual(len(loaded.rounds), 1)
        self.assertEqual(loaded.rounds[0].matches[0].participant1_id, 101)


class TestTournamentEngine(unittest.TestCase):
    """Test TournamentEngine orchestrator, validations, and standings sorting."""

    def setUp(self):
        self.engine = TournamentEngine()
        self.engine.register_format(TournamentFormat.SINGLE_ELIMINATION, DummyFormat())

    def test_engine_validates_minimum_participants(self):
        rules = TournamentRules(format=TournamentFormat.SINGLE_ELIMINATION)
        t = Tournament(1, "Mini Tourney", "Badminton", "Singles", rules)
        t.add_participant(Player(101, "Solo Player", 1))

        with self.assertRaises(ValueError):
            self.engine.generate_fixtures(t)

    def test_engine_fixture_generation_and_result_recording(self):
        rules = TournamentRules(format=TournamentFormat.SINGLE_ELIMINATION)
        t = Tournament(1, "Test Open", "Badminton", "Singles", rules)
        p1 = Player(101, "Player 1", 1)
        p2 = Player(102, "Player 2", 2)
        t.add_participant(p1)
        t.add_participant(p2)

        rounds = self.engine.generate_fixtures(t)
        self.assertEqual(len(rounds), 1)
        self.assertEqual(t.status, TournamentStatus.ONGOING)
        self.assertEqual(len(t.standings), 2)

        # Record result
        success = self.engine.record_result(t, match_id=1, winner_id=101)
        self.assertTrue(success)
        self.assertEqual(t.status, TournamentStatus.COMPLETED)

        # Verify standings sorted: winner (101) with 1 point should be first
        self.assertEqual(t.standings[0].participant_id, 101)
        self.assertEqual(t.standings[0].wins, 1)
        self.assertEqual(t.standings[1].participant_id, 102)
        self.assertEqual(t.standings[1].losses, 1)

    def test_tiebreak_sorting_point_difference(self):
        rules = TournamentRules(tie_break_method=TieBreakMethod.POINT_DIFFERENCE)
        t = Tournament(1, "Tiebreak Test", "Badminton", "Singles", rules)
        p1 = Player(101, "Player A", 1)
        p2 = Player(102, "Player B", 2)
        t.add_participant(p1)
        t.add_participant(p2)
        self.engine.initialize_standings(t)

        s1 = t.find_standing_by_participant_id(101)
        s2 = t.find_standing_by_participant_id(102)

        # Equal points (1 win each)
        s1.points = 1.0
        s1.points_scored = 50
        s1.points_conceded = 40  # diff = +10

        s2.points = 1.0
        s2.points_scored = 60
        s2.points_conceded = 30  # diff = +30 (superior)

        self.engine.sort_standings(t)
        self.assertEqual(t.standings[0].participant_id, 102)
        self.assertEqual(t.standings[1].participant_id, 101)

    def test_tiebreak_sorting_head_to_head(self):
        rules = TournamentRules(tie_break_method=TieBreakMethod.HEAD_TO_HEAD)
        t = Tournament(1, "H2H Test", "Badminton", "Singles", rules)
        p1 = Player(101, "Player A", 1)
        p2 = Player(102, "Player B", 2)
        t.add_participant(p1)
        t.add_participant(p2)
        self.engine.initialize_standings(t)

        s1 = t.find_standing_by_participant_id(101)
        s2 = t.find_standing_by_participant_id(102)

        # Equal points (1 win each against others)
        s1.points = 2.0
        s2.points = 2.0
        # 101 defeated 102
        s1.record_head_to_head_win(102)

        self.engine.sort_standings(t)
        self.assertEqual(t.standings[0].participant_id, 101)
        self.assertEqual(t.standings[1].participant_id, 102)


if __name__ == "__main__":
    unittest.main()
