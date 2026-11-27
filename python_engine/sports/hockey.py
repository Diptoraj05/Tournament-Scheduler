"""Hockey (Field and Ice Hockey) sport configuration and score validation engine."""

from typing import Dict, Any, Optional
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Hockey(BaseSport):
    """Hockey sport rules implementation supporting periods, overtime, and shootouts."""

    def __init__(
        self,
        hockey_type: str = "Field Hockey",
        periods: int = 4,
        period_duration_minutes: int = 15,
        default_rest_minutes: int = 90,
    ):
        self.hockey_type = hockey_type
        self.periods = int(periods)
        self.period_duration_minutes = int(period_duration_minutes)
        self._duration = (self.periods * self.period_duration_minutes) + 30
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Hockey"

    @property
    def default_match_duration_minutes(self) -> int:
        return self._duration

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
        """Validate hockey score, supporting regulation, overtime, and penalty shootouts."""
        g1 = score_data.get("goals1", score_data.get("p1_goals", score_data.get("p1_score")))
        g2 = score_data.get("goals2", score_data.get("p2_goals", score_data.get("p2_score")))

        if g1 is None or g2 is None:
            # Check period scores
            p_scores = score_data.get("periods")
            if p_scores and isinstance(p_scores, list):
                g1 = sum(p[0] if isinstance(p, (list, tuple)) else p.get("p1", 0) for p in p_scores)
                g2 = sum(p[1] if isinstance(p, (list, tuple)) else p.get("p2", 0) for p in p_scores)

        if g1 is None or g2 is None:
            return MatchValidationResult(
                is_valid=False,
                error_message="Hockey score must specify 'goals1' and 'goals2'.",
            )

        if not isinstance(g1, int) or not isinstance(g2, int) or g1 < 0 or g2 < 0:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Hockey goals cannot be negative: ({g1}, {g2}).",
            )

        # Overtime goals
        ot_data = score_data.get("overtime", score_data.get("extra_time"))
        ot_g1, ot_g2 = 0, 0
        has_ot = False
        if ot_data:
            if isinstance(ot_data, dict):
                ot_g1 = ot_data.get("goals1", 0)
                ot_g2 = ot_data.get("goals2", 0)
            elif isinstance(ot_data, (list, tuple)) and len(ot_data) == 2:
                ot_g1, ot_g2 = ot_data
            if ot_g1 < 0 or ot_g2 < 0:
                return MatchValidationResult(
                    is_valid=False,
                    error_message="Overtime goals cannot be negative.",
                )
            has_ot = True

        total_g1 = g1 + ot_g1
        total_g2 = g2 + ot_g2

        # Shootout
        so_data = score_data.get("shootout")
        so_g1, so_g2 = None, None
        has_so = False
        if so_data:
            if isinstance(so_data, dict):
                so_g1 = so_data.get("goals1", so_data.get("p1"))
                so_g2 = so_data.get("goals2", so_data.get("p2"))
            elif isinstance(so_data, (list, tuple)) and len(so_data) == 2:
                so_g1, so_g2 = so_data
            if so_g1 is not None and so_g2 is not None:
                if so_g1 < 0 or so_g2 < 0:
                    return MatchValidationResult(
                        is_valid=False,
                        error_message="Shootout score cannot be negative.",
                    )
                has_so = True

        if total_g1 > total_g2:
            summary = f"{total_g1}-{total_g2}" + (" (OT)" if has_ot else "")
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant1_id,
                loser_id=participant2_id,
                is_draw=False,
                p1_score=total_g1,
                p2_score=total_g2,
                summary=summary,
                details={"goals1": g1, "goals2": g2, "ot1": ot_g1, "ot2": ot_g2},
            )
        elif total_g2 > total_g1:
            summary = f"{total_g1}-{total_g2}" + (" (OT)" if has_ot else "")
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant2_id,
                loser_id=participant1_id,
                is_draw=False,
                p1_score=total_g1,
                p2_score=total_g2,
                summary=summary,
                details={"goals1": g1, "goals2": g2, "ot1": ot_g1, "ot2": ot_g2},
            )
        else:
            # Tied
            if has_so:
                if so_g1 == so_g2:
                    return MatchValidationResult(
                        is_valid=False,
                        error_message="Penalty shootout cannot end in a tie.",
                    )
                so_winner = participant1_id if so_g1 > so_g2 else participant2_id
                so_loser = participant2_id if so_winner == participant1_id else participant1_id
                summary = f"{total_g1}-{total_g2} (SO: {so_g1}-{so_g2})"
                return MatchValidationResult(
                    is_valid=True,
                    winner_id=so_winner,
                    loser_id=so_loser,
                    is_draw=False,
                    p1_score=total_g1,
                    p2_score=total_g2,
                    summary=summary,
                    details={"goals1": g1, "goals2": g2, "shootout1": so_g1, "shootout2": so_g2},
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
                    details={"goals1": g1, "goals2": g2},
                )
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=(
                        f"Match ended in a {total_g1}-{total_g2} draw, but competition rules require a winner. "
                        "Overtime or penalty shootout is required."
                    ),
                )
