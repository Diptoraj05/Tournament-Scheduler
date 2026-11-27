"""Football (Soccer) sport configuration and score validation engine."""

from typing import Dict, Any, Optional
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Football(BaseSport):
    """Football sport rules implementation supporting regulation time, extra time, and penalty shootouts."""

    def __init__(
        self,
        regulation_minutes: int = 90,
        extra_time_minutes: int = 30,
        default_rest_minutes: int = 120,
    ):
        self.regulation_minutes = int(regulation_minutes)
        self.extra_time_minutes = int(extra_time_minutes)
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Football"

    @property
    def default_match_duration_minutes(self) -> int:
        return self.regulation_minutes

    @property
    def default_rest_minutes(self) -> int:
        return self._rest

    @property
    def allows_draws_by_nature(self) -> bool:
        return True

    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = True,
    ) -> MatchValidationResult:
        """Validate football score including goals, extra time, and penalty shootout."""
        # Support flexible keys: goals1/goals2 or p1_goals/p2_goals or regular_time: (g1, g2)
        g1 = score_data.get("goals1", score_data.get("p1_goals"))
        g2 = score_data.get("goals2", score_data.get("p2_goals"))

        if g1 is None or g2 is None:
            return MatchValidationResult(
                is_valid=False,
                error_message="Football score must specify 'goals1' and 'goals2'.",
            )

        if not isinstance(g1, int) or not isinstance(g2, int) or g1 < 0 or g2 < 0:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Goals cannot be negative or non-integer: ({g1}, {g2}).",
            )

        # Check for extra time
        et_data = score_data.get("extra_time")
        et_g1, et_g2 = 0, 0
        has_extra_time = False

        if et_data:
            if isinstance(et_data, dict):
                et_g1 = et_data.get("goals1", 0)
                et_g2 = et_data.get("goals2", 0)
            elif isinstance(et_data, (list, tuple)) and len(et_data) == 2:
                et_g1, et_g2 = et_data
            if et_g1 < 0 or et_g2 < 0:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Extra time goals cannot be negative: ({et_g1}, {et_g2}).",
                )
            has_extra_time = True

        total_g1 = g1 + et_g1
        total_g2 = g2 + et_g2

        # Check for penalty shootout
        pen_data = score_data.get("penalties")
        pen_g1, pen_g2 = None, None
        has_penalties = False

        if pen_data:
            if isinstance(pen_data, dict):
                pen_g1 = pen_data.get("goals1", pen_data.get("p1"))
                pen_g2 = pen_data.get("goals2", pen_data.get("p2"))
            elif isinstance(pen_data, (list, tuple)) and len(pen_data) == 2:
                pen_g1, pen_g2 = pen_data
            if pen_g1 is not None and pen_g2 is not None:
                if pen_g1 < 0 or pen_g2 < 0:
                    return MatchValidationResult(
                        is_valid=False,
                        error_message="Penalty scores cannot be negative.",
                    )
                has_penalties = True

        # Evaluation
        if total_g1 > total_g2:
            summary = f"{total_g1}-{total_g2}" + (" (AET)" if has_extra_time else "")
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant1_id,
                loser_id=participant2_id,
                is_draw=False,
                p1_score=total_g1,
                p2_score=total_g2,
                summary=summary,
                details={"goals1": g1, "goals2": g2, "et_goals1": et_g1, "et_goals2": et_g2},
            )
        elif total_g2 > total_g1:
            summary = f"{total_g1}-{total_g2}" + (" (AET)" if has_extra_time else "")
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant2_id,
                loser_id=participant1_id,
                is_draw=False,
                p1_score=total_g1,
                p2_score=total_g2,
                summary=summary,
                details={"goals1": g1, "goals2": g2, "et_goals1": et_g1, "et_goals2": et_g2},
            )
        else:
            # Score is tied
            if has_penalties:
                if pen_g1 == pen_g2:
                    return MatchValidationResult(
                        is_valid=False,
                        error_message="Penalty shootout cannot end in a tie.",
                    )
                pen_winner = participant1_id if pen_g1 > pen_g2 else participant2_id
                pen_loser = participant2_id if pen_winner == participant1_id else participant1_id
                summary = f"{total_g1}-{total_g2} (Pens: {pen_g1}-{pen_g2})"
                return MatchValidationResult(
                    is_valid=True,
                    winner_id=pen_winner,
                    loser_id=pen_loser,
                    is_draw=False,
                    p1_score=total_g1,
                    p2_score=total_g2,
                    summary=summary,
                    details={
                        "goals1": g1,
                        "goals2": g2,
                        "et_goals1": et_g1,
                        "et_goals2": et_g2,
                        "penalties1": pen_g1,
                        "penalties2": pen_g2,
                    },
                )

            if allow_draws:
                summary = f"{total_g1}-{total_g2} (Draw)"
                return MatchValidationResult(
                    is_valid=True,
                    winner_id=-1,
                    loser_id=-1,
                    is_draw=True,
                    p1_score=total_g1,
                    p2_score=total_g2,
                    summary=summary,
                    details={"goals1": g1, "goals2": g2, "et_goals1": et_g1, "et_goals2": et_g2},
                )
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=(
                        f"Match ended in a {total_g1}-{total_g2} draw, but competition rules require a winner. "
                        "Extra time or penalty shootout is required."
                    ),
                )
