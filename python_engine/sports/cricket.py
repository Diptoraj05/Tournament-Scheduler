"""Cricket sport configuration and match result validation engine."""

from typing import Dict, Any, Optional
from python_engine.sports.base_sport import BaseSport, MatchValidationResult


class Cricket(BaseSport):
    """Cricket rules implementation supporting limited overs (T20, ODI), innings, and super overs."""

    def __init__(
        self,
        format_name: str = "T20",
        max_overs: float = 20.0,
        max_wickets: int = 10,
        default_match_duration_minutes: int = 210,
        default_rest_minutes: int = 180,
    ):
        self.format_name = format_name
        self.max_overs = float(max_overs)
        self.max_wickets = int(max_wickets)
        self._duration = int(default_match_duration_minutes)
        self._rest = int(default_rest_minutes)

    @property
    def sport_name(self) -> str:
        return "Cricket"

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
        """Validate cricket innings scores (runs, wickets, overs) and super over if tied."""
        inn1 = score_data.get("innings1", score_data.get("team1"))
        inn2 = score_data.get("innings2", score_data.get("team2"))

        if not inn1 or not inn2 or not isinstance(inn1, dict) or not isinstance(inn2, dict):
            return MatchValidationResult(
                is_valid=False,
                error_message="Cricket score must contain 'innings1' and 'innings2' dicts with 'runs' and 'wickets'.",
            )

        r1 = inn1.get("runs")
        w1 = inn1.get("wickets", 0)
        o1 = inn1.get("overs", 0.0)

        r2 = inn2.get("runs")
        w2 = inn2.get("wickets", 0)
        o2 = inn2.get("overs", 0.0)

        if r1 is None or r2 is None:
            return MatchValidationResult(
                is_valid=False,
                error_message="Both innings must specify 'runs'.",
            )

        if r1 < 0 or r2 < 0 or w1 < 0 or w2 < 0 or o1 < 0 or o2 < 0:
            return MatchValidationResult(
                is_valid=False,
                error_message="Runs, wickets, and overs cannot be negative.",
            )

        if w1 > self.max_wickets or w2 > self.max_wickets:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Wickets cannot exceed maximum of {self.max_wickets}: ({w1}, {w2}).",
            )

        if o1 > self.max_overs + 0.5 or o2 > self.max_overs + 0.5:
            return MatchValidationResult(
                is_valid=False,
                error_message=f"Overs cannot exceed scheduled maximum of {self.max_overs}.",
            )

        # Team 1 batted first, Team 2 chased
        inn1_str = f"{r1}/{w1} ({o1} ov)"
        inn2_str = f"{r2}/{w2} ({o2} ov)"

        if r1 > r2:
            margin = r1 - r2
            summary = f"Team 1 won by {margin} runs ({inn1_str} vs {inn2_str})"
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant1_id,
                loser_id=participant2_id,
                is_draw=False,
                p1_score=r1,
                p2_score=r2,
                summary=summary,
                details={"innings1": inn1, "innings2": inn2},
            )
        elif r2 > r1:
            wickets_left = self.max_wickets - w2
            summary = f"Team 2 won by {wickets_left} wickets ({inn2_str} vs {inn1_str})"
            return MatchValidationResult(
                is_valid=True,
                winner_id=participant2_id,
                loser_id=participant1_id,
                is_draw=False,
                p1_score=r1,
                p2_score=r2,
                summary=summary,
                details={"innings1": inn1, "innings2": inn2},
            )
        else:
            # Scores are tied!
            super_over = score_data.get("super_over")
            if super_over:
                so_r1 = super_over.get("runs1", super_over.get("team1_runs", 0))
                so_r2 = super_over.get("runs2", super_over.get("team2_runs", 0))
                if so_r1 == so_r2:
                    return MatchValidationResult(
                        is_valid=False,
                        error_message="Super over cannot end in equal runs without a secondary tiebreak.",
                    )
                so_winner = participant1_id if so_r1 > so_r2 else participant2_id
                so_loser = participant2_id if so_winner == participant1_id else participant1_id
                summary = f"Match tied {r1}-{r2}; won on Super Over ({so_r1}-{so_r2})"
                return MatchValidationResult(
                    is_valid=True,
                    winner_id=so_winner,
                    loser_id=so_loser,
                    is_draw=False,
                    p1_score=r1,
                    p2_score=r2,
                    summary=summary,
                    details={"innings1": inn1, "innings2": inn2, "super_over": super_over},
                )

            if allow_draws:
                summary = f"Match Tied ({inn1_str} vs {inn2_str})"
                return MatchValidationResult(
                    is_valid=True,
                    winner_id=-1,
                    loser_id=-1,
                    is_draw=True,
                    p1_score=r1,
                    p2_score=r2,
                    summary=summary,
                    details={"innings1": inn1, "innings2": inn2},
                )
            else:
                return MatchValidationResult(
                    is_valid=False,
                    error_message=f"Match tied {r1}-{r2}, but competition requires a winner. Super Over required.",
                )
