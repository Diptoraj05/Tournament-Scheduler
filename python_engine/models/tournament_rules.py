"""Tournament rules configuration mirroring C++ TournamentRules.h."""

from typing import Dict, Any, Optional
from python_engine.models.enums import (
    TournamentFormat,
    MatchFormat,
    SeedingMethod,
    ByePolicy,
    TieBreakMethod,
)


class TournamentRules:
    """Encapsulates all governing rules, scoring parameters, and structural constraints."""

    def __init__(
        self,
        format: TournamentFormat = TournamentFormat.SINGLE_ELIMINATION,
        match_format: MatchFormat = MatchFormat.BEST_OF_3,
        points_per_game: int = 21,
        win_by: int = 2,
        maximum_points: int = 30,
        seeding_method: SeedingMethod = SeedingMethod.RANKING,
        bye_policy: ByePolicy = ByePolicy.HIGHEST_SEEDS,
        rest_minutes: int = 15,
        match_duration_minutes: int = 30,
        tie_break_method: TieBreakMethod = TieBreakMethod.POINT_DIFFERENCE,
        number_of_groups: int = 0,
        qualifiers_per_group: int = 0,
        swiss_rounds: int = 0,
        allow_grand_final_reset: bool = True,
        points_for_win: float = 1.0,
        points_for_draw: float = 0.5,
        points_for_loss: float = 0.0,
        custom_rules: Optional[Dict[str, Any]] = None,
    ):
        self.format = (
            format if isinstance(format, TournamentFormat) else TournamentFormat(format)
        )
        self.match_format = (
            match_format if isinstance(match_format, MatchFormat) else MatchFormat(match_format)
        )
        self.points_per_game = int(points_per_game)
        self.win_by = int(win_by)
        self.maximum_points = int(maximum_points)
        self.seeding_method = (
            seeding_method if isinstance(seeding_method, SeedingMethod) else SeedingMethod(seeding_method)
        )
        self.bye_policy = (
            bye_policy if isinstance(bye_policy, ByePolicy) else ByePolicy(bye_policy)
        )
        self.rest_minutes = int(rest_minutes)
        self.match_duration_minutes = int(match_duration_minutes)
        self.tie_break_method = (
            tie_break_method if isinstance(tie_break_method, TieBreakMethod) else TieBreakMethod(tie_break_method)
        )
        self.number_of_groups = int(number_of_groups)
        self.qualifiers_per_group = int(qualifiers_per_group)

        # Extended settings
        self.swiss_rounds = int(swiss_rounds)
        self.allow_grand_final_reset = bool(allow_grand_final_reset)
        self.points_for_win = float(points_for_win)
        self.points_for_draw = float(points_for_draw)
        self.points_for_loss = float(points_for_loss)
        self.custom_rules: Dict[str, Any] = dict(custom_rules or {})

    # Compatibility getters matching C++
    @property
    def pointsPerGame(self) -> int:
        return self.points_per_game

    @property
    def winBy(self) -> int:
        return self.win_by

    @property
    def maximumPoints(self) -> int:
        return self.maximum_points

    @property
    def seedingMethod(self) -> SeedingMethod:
        return self.seeding_method

    @property
    def byePolicy(self) -> ByePolicy:
        return self.bye_policy

    @property
    def restMinutes(self) -> int:
        return self.rest_minutes

    @property
    def matchDurationMinutes(self) -> int:
        return self.match_duration_minutes

    @property
    def tieBreakMethod(self) -> TieBreakMethod:
        return self.tie_break_method

    @property
    def numberOfGroups(self) -> int:
        return self.number_of_groups

    @property
    def qualifiersPerGroup(self) -> int:
        return self.qualifiers_per_group

    def to_dict(self) -> Dict[str, Any]:
        """Serialize rules to dict matching C++ JSON schema."""
        return {
            "format": self.format.value,
            "matchFormat": self.match_format.value,
            "pointsPerGame": self.points_per_game,
            "winBy": self.win_by,
            "maximumPoints": self.maximum_points,
            "seedingMethod": self.seeding_method.value,
            "byePolicy": self.bye_policy.value,
            "restMinutes": self.rest_minutes,
            "matchDurationMinutes": self.match_duration_minutes,
            "tieBreakMethod": self.tie_break_method.value,
            "numberOfGroups": self.number_of_groups,
            "qualifiersPerGroup": self.qualifiers_per_group,
            "swissRounds": self.swiss_rounds,
            "allowGrandFinalReset": self.allow_grand_final_reset,
            "pointsForWin": self.points_for_win,
            "pointsForDraw": self.points_for_draw,
            "pointsForLoss": self.points_for_loss,
            "customRules": self.custom_rules,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TournamentRules":
        """Deserialize rules from dict."""
        return cls(
            format=TournamentFormat(data.get("format", TournamentFormat.SINGLE_ELIMINATION.value)),
            match_format=MatchFormat(data.get("matchFormat", data.get("match_format", MatchFormat.BEST_OF_3.value))),
            points_per_game=data.get("pointsPerGame", data.get("points_per_game", 21)),
            win_by=data.get("winBy", data.get("win_by", 2)),
            maximum_points=data.get("maximumPoints", data.get("maximum_points", 30)),
            seeding_method=SeedingMethod(
                data.get("seedingMethod", data.get("seeding_method", SeedingMethod.RANKING.value))
            ),
            bye_policy=ByePolicy(
                data.get("byePolicy", data.get("bye_policy", ByePolicy.HIGHEST_SEEDS.value))
            ),
            rest_minutes=data.get("restMinutes", data.get("rest_minutes", 15)),
            match_duration_minutes=data.get(
                "matchDurationMinutes", data.get("match_duration_minutes", 30)
            ),
            tie_break_method=TieBreakMethod(
                data.get("tieBreakMethod", data.get("tie_break_method", TieBreakMethod.POINT_DIFFERENCE.value))
            ),
            number_of_groups=data.get("numberOfGroups", data.get("number_of_groups", 0)),
            qualifiers_per_group=data.get("qualifiersPerGroup", data.get("qualifiers_per_group", 0)),
            swiss_rounds=data.get("swissRounds", data.get("swiss_rounds", 0)),
            allow_grand_final_reset=data.get(
                "allowGrandFinalReset", data.get("allow_grand_final_reset", True)
            ),
            points_for_win=float(data.get("pointsForWin", data.get("points_for_win", 1.0))),
            points_for_draw=float(data.get("pointsForDraw", data.get("points_for_draw", 0.5))),
            points_for_loss=float(data.get("pointsForLoss", data.get("points_for_loss", 0.0))),
            custom_rules=data.get("customRules", data.get("custom_rules", {})),
        )

    def __repr__(self) -> str:
        return f"<TournamentRules format={self.format.value} matchFormat={self.match_format.value}>"
