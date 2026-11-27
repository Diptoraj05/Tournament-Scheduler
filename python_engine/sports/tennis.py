"""Tennis sport configuration and score validation engine."""

from typing import Dict, Any, List
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Tennis(BaseSport):
    """Tennis sport rules implementation supporting sets, games, and tie-breaks."""

    def __init__(
        self,
        sets_to_win: int = 2,
        games_per_set: int = 6,
        tiebreak_points: int = 7,
        default_match_duration_minutes: int = 120,
        default_rest_minutes: int = 60,
    ):
        self.sets_to_win = int(sets_to_win)
        self.games_per_set = int(games_per_set)
        self.tiebreak_points = int(tiebreak_points)
        self._duration = int(default_match_duration_minutes)
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Tennis"

    @property
    def default_match_duration_minutes(self) -> int:
        return self._duration

    @property
    def default_rest_minutes(self) -> int:
        return self._rest

    @property
    def allows_draws_by_nature(self) -> bool:
        return False

    def is_set_finished(self, g1: int, g2: int) -> bool:
        """A tennis set is finished if:
        - One player has at least games_per_set (6) and leads by >= 2 (e.g. 6-0 to 6-4, 7-5).
        - Or 7-6 (tiebreak).
        """
        if g1 < self.games_per_set and g2 < self.games_per_set:
            return False

        # Regular advantage set (6-0 through 6-4, 7-5)
        if (g1 >= self.games_per_set or g2 >= self.games_per_set) and abs(g1 - g2) >= 2:
            return True

        # Tie-break set (7-6 or 6-7)
        if (g1 == self.games_per_set + 1 and g2 == self.games_per_set) or (
            g2 == self.games_per_set + 1 and g1 == self.games_per_set
        ):
            return True

        return False

    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = False,
    ) -> MatchValidationResult:
        """Validate set game scores and evaluate winner."""
        raw_sets = score_data.get("sets")
        if not raw_sets or not isinstance(raw_sets, list):
            return MatchValidationResult(
                is_valid=False,
                error_message="Tennis score must contain a non-empty 'sets' list of (g1, g2) game scores.",
            )

        p1_sets = 0
        p2_sets = 0
        total_p1_games = 0
        total_p2_games = 0
        set_strings = []

        for idx, s in enumerate(raw_sets):
            if isinstance(s, (list, tuple)) and len(s) == 2:
                g1, g2 = s
            elif isinstance(s, dict) and "g1" in s and "g2" in s:
                g1, g2 = s["g1"], s["g2"]
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Set #{idx + 1} score format invalid. Expected (g1, g2).",
                )

            if not isinstance(g1, int) or not isinstance(g2, int) or g1 < 0 or g2 < 0:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Set #{idx + 1} game scores cannot be negative: ({g1}, {g2}).",
                )

            if not self.is_set_finished(g1, g2):
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Set #{idx + 1} score ({g1}-{g2}) is invalid or unfinished in standard tennis.",
                )

            total_p1_games += g1
            total_p2_games += g2
            set_strings.append(f"{g1}-{g2}")

            if g1 > g2:
                p1_sets += 1
            else:
                p2_sets += 1

            if (p1_sets == self.sets_to_win or p2_sets == self.sets_to_win) and idx < len(raw_sets) - 1:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Match was already decided after set #{idx + 1} ({p1_sets}-{p2_sets}). Extra sets played.",
                )

        if p1_sets < self.sets_to_win and p2_sets < self.sets_to_win:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Match unfinished. Required {self.sets_to_win} sets to win, but score is {p1_sets}-{p2_sets}.",
            )

        winner_id = participant1_id if p1_sets > p2_sets else participant2_id
        loser_id = participant2_id if winner_id == participant1_id else participant1_id

        return MatchValidationResult(
            is_valid=True,
            winner_id=winner_id,
            loser_id=loser_id,
            is_draw=False,
            p1_score=total_p1_games,
            p2_score=total_p2_games,
            summary=f"{p1_sets}-{p2_sets} (" + " ".join(set_strings) + ")",
            details={
                "p1_sets": p1_sets,
                "p2_sets": p2_sets,
                "set_scores": set_strings,
            },
        )
