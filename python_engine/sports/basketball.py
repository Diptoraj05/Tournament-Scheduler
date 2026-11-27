"""Basketball sport configuration and score validation engine."""

from typing import Dict, Any, Optional, List
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Basketball(BaseSport):
    """Basketball sport rules implementation (4 quarters, overtime, no draws permitted)."""

    def __init__(
        self,
        quarters: int = 4,
        quarter_duration_minutes: int = 10,
        overtime_duration_minutes: int = 5,
        default_rest_minutes: int = 120,
    ):
        self.quarters = int(quarters)
        self.quarter_duration_minutes = int(quarter_duration_minutes)
        self.overtime_duration_minutes = int(overtime_duration_minutes)
        self._duration = (self.quarters * self.quarter_duration_minutes) + 40  # includes halftime/timeouts
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Basketball"

    @property
    def default_match_duration_minutes(self) -> int:
        return self._duration

    @property
    def default_rest_minutes(self) -> int:
        return self._rest

    @property
    def allows_draws_by_nature(self) -> bool:
        # Basketball rules strictly disallow draws in any official competition
        return False

    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = False,
    ) -> MatchValidationResult:
        """Validate basketball score, rejecting tied final scores."""
        pts1 = score_data.get("points1", score_data.get("team1_points", score_data.get("p1_score")))
        pts2 = score_data.get("points2", score_data.get("team2_points", score_data.get("p2_score")))

        if pts1 is None or pts2 is None:
            # Check if quarter scores were supplied instead
            q_scores = score_data.get("quarters")
            if q_scores and isinstance(q_scores, list):
                pts1 = sum(q[0] if isinstance(q, (list, tuple)) else q.get("p1", 0) for q in q_scores)
                pts2 = sum(q[1] if isinstance(q, (list, tuple)) else q.get("p2", 0) for q in q_scores)
                ot_scores = score_data.get("overtimes", [])
                for ot in ot_scores:
                    pts1 += ot[0] if isinstance(ot, (list, tuple)) else ot.get("p1", 0)
                    pts2 += ot[1] if isinstance(ot, (list, tuple)) else ot.get("p2", 0)

        if pts1 is None or pts2 is None:
            return MatchValidationResult(
                is_valid=False,
                error_message="Basketball score must specify 'points1' and 'points2'.",
            )

        if not isinstance(pts1, int) or not isinstance(pts2, int) or pts1 < 0 or pts2 < 0:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Basketball points cannot be negative: ({pts1}, {pts2}).",
            )

        # Under official basketball rules, matches cannot end in a draw
        if pts1 == pts2:
            return MatchValidationResult(
                is_valid=False,
                error_message=(
                    f"A basketball match cannot end in a tie ({pts1}-{pts2}). "
                    "Overtime periods must be played until a winner is decided."
                ),
            )

        winner_id = participant1_id if pts1 > pts2 else participant2_id
        loser_id = participant2_id if winner_id == participant1_id else participant1_id

        summary = f"{pts1}-{pts2}"
        ot_count = score_data.get("overtime_count", 0)
        if ot_count > 0:
            summary += f" ({ot_count}OT)"

        return MatchValidationResult(
            is_valid=True,
            winner_id=winner_id,
            loser_id=loser_id,
            is_draw=False,
            p1_score=pts1,
            p2_score=pts2,
            summary=summary,
            details={"points1": pts1, "points2": pts2, "overtime_count": ot_count},
        )
