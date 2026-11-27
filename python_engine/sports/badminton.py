"""Badminton sport configuration and score validation mirroring C++ BadmintonRules.h."""

from typing import Dict, Any, List, Union
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Badminton(BaseSport):
    """Badminton sport rules implementation strictly adhering to BWF / C++ rules."""

    def __init__(
        self,
        points_to_win: int = 21,
        win_by: int = 2,
        maximum_points: int = 30,
        games_to_win: int = 2,
        default_match_duration_minutes: int = 45,
        default_rest_minutes: int = 30,
    ):
        self.points_to_win = int(points_to_win)
        self.win_by = int(win_by)
        self.maximum_points = int(maximum_points)
        self.games_to_win = int(games_to_win)
        self._duration = int(default_match_duration_minutes)
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Badminton"

    @property
    def default_match_duration_minutes(self) -> int:
        return self._duration

    @property
    def default_rest_minutes(self) -> int:
        return self._rest

    @property
    def allows_draws_by_nature(self) -> bool:
        return False

    def is_game_finished(self, score1: int, score2: int) -> bool:
        """Check if an individual game has completed under BWF rules."""
        if score1 < self.points_to_win and score2 < self.points_to_win:
            return False

        # Maximum score reached (sudden death cap at 30)
        if score1 >= self.maximum_points or score2 >= self.maximum_points:
            return True

        # Win by 2 margin
        if score1 >= self.points_to_win or score2 >= self.points_to_win:
            return abs(score1 - score2) >= self.win_by

        return False

    def get_game_winner(self, score1: int, score2: int) -> int:
        """Returns 1 if participant 1 won the game, 2 if participant 2 won, or -1 if unfinished."""
        if not self.is_game_finished(score1, score2):
            return -1
        if score1 > score2:
            return 1
        elif score2 > score1:
            return 2
        return -1

    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = False,
    ) -> MatchValidationResult:
        """Validate game scores list and evaluate match winner."""
        raw_games = score_data.get("games")
        if raw_games is None or not isinstance(raw_games, list) or len(raw_games) == 0:
            return MatchValidationResult(
                is_valid=False,
                error_message="Badminton score must contain a non-empty 'games' list.",
            )

        p1_games = 0
        p2_games = 0
        total_p1_points = 0
        total_p2_points = 0
        game_summaries = []

        for idx, g in enumerate(raw_games):
            if isinstance(g, (list, tuple)) and len(g) == 2:
                s1, s2 = g
            elif isinstance(g, dict) and "score1" in g and "score2" in g:
                s1, s2 = g["score1"], g["score2"]
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score format invalid. Expected (s1, s2) or {{'score1': s1, 'score2': s2}}.",
                )

            # Validate scores are non-negative integers
            if not isinstance(s1, int) or not isinstance(s2, int) or s1 < 0 or s2 < 0:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} scores cannot be negative: ({s1}, {s2}).",
                )

            # Scores cannot exceed maximum points cap
            if s1 > self.maximum_points or s2 > self.maximum_points:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score exceeds maximum allowed cap of {self.maximum_points}: ({s1}, {s2}).",
                )

            if not self.is_game_finished(s1, s2):
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Game #{idx + 1} score ({s1}-{s2}) is not a finished game. Need {self.points_to_win} pts with {self.win_by}-pt margin or {self.maximum_points} cap.",
                )

            total_p1_points += s1
            total_p2_points += s2
            game_summaries.append(f"{s1}-{s2}")

            winner = self.get_game_winner(s1, s2)
            if winner == 1:
                p1_games += 1
            else:
                p2_games += 1

            # Check if match was already won before this game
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
