"""Table Tennis (Ping Pong) sport configuration and score validation engine."""

from typing import Dict, Any, List
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class TableTennis(BaseSport):
    """Table Tennis sport rules implementation (ITTF rules: 11 points, win by 2, best of 5 or 7)."""

    def __init__(
        self,
        points_to_win: int = 11,
        win_by: int = 2,
        games_to_win: int = 3,
        default_match_duration_minutes: int = 45,
        default_rest_minutes: int = 30,
    ):
        self.points_to_win = int(points_to_win)
        self.win_by = int(win_by)
        self.games_to_win = int(games_to_win)
        self._duration = int(default_match_duration_minutes)
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Table Tennis"

    @property
    def default_match_duration_minutes(self) -> int:
        return self._duration

    @property
    def default_rest_minutes(self) -> int:
        return self._rest

    @property
    def allows_draws_by_nature(self) -> bool:
        return False

    def is_game_finished(self, s1: int, s2: int) -> bool:
        """A table tennis game is finished when one player reaches points_to_win (11) with a margin of >= 2."""
        if s1 < self.points_to_win and s2 < self.points_to_win:
            return False
        return abs(s1 - s2) >= self.win_by

    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = False,
    ) -> MatchValidationResult:
        """Validate game scores list and evaluate winner."""
        raw_games = score_data.get("games")
        if not raw_games or not isinstance(raw_games, list):
            return MatchValidationResult(
                is_valid=False,
                error_message="Table Tennis score must contain a non-empty 'games' list of (s1, s2).",
            )

        p1_games = 0
        p2_games = 0
        total_p1_points = 0
        total_p2_points = 0
        game_summaries = []

        for idx, g in enumerate(raw_games):
            if isinstance(g, (list, tuple)) and len(g) == 2:
                s1, s2 = g
            elif isinstance(g, dict) and "s1" in g and "s2" in g:
                s1, s2 = g["s1"], g["s2"]
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score format invalid. Expected (s1, s2).",
                )

            if not isinstance(s1, int) or not isinstance(s2, int) or s1 < 0 or s2 < 0:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score cannot be negative: ({s1}, {s2}).",
                )

            if not self.is_game_finished(s1, s2):
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score ({s1}-{s2}) is unfinished in Table Tennis (need {self.points_to_win} with {self.win_by}-pt margin).",
                )

            total_p1_points += s1
            total_p2_points += s2
            game_summaries.append(f"{s1}-{s2}")

            if s1 > s2:
                p1_games += 1
            else:
                p2_games += 1

            if (p1_games == self.games_to_win or p2_games == self.games_to_win) and idx < len(raw_games) - 1:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Match was already decided after game #{idx + 1} ({p1_games}-{p2_games}). Extra games played.",
                )

        if p1_games < self.games_to_win and p2_games < self.games_to_win:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Match unfinished. Required {self.games_to_win} games to win, but score is {p1_games}-{p2_games}.",
            )

        winner_id = participant1_id if p1_games > p2_games else participant2_id
        loser_id = participant2_id if winner_id == participant1_id else participant1_id

        return MatchValidationResult(
            is_valid=True,
            winner_id=winner_id,
            loser_id=loser_id,
            is_draw=False,
            p1_score=total_p1_points,
            p2_score=total_p2_points,
            summary=f"{p1_games}-{p2_games} (" + ", ".join(game_summaries) + ")",
            details={
                "p1_games": p1_games,
                "p2_games": p2_games,
                "game_scores": game_summaries,
            },
        )
