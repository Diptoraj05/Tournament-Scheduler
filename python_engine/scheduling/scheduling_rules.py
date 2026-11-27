"""Scheduling rules and configuration for tournament match scheduling."""

from dataclasses import dataclass, field
from datetime import datetime, time
from typing import Optional, Dict, List, Tuple, Any


@dataclass
class SchedulingRules:
    """Encapsulates all configuration parameters for scheduling tournament matches.

    Organizer-supplied values override sport defaults. The scheduler uses these
    rules to assign matches to venues and time slots.
    """

    # Match timing
    match_duration_minutes: int = 45
    """Duration of each match in minutes (can override sport default)."""

    changeover_minutes: int = 10
    """Buffer time between consecutive matches at the same venue."""

    min_rest_minutes: int = 30
    """Minimum rest period a participant must have between matches."""

    # Tournament window
    tournament_start: Optional[datetime] = None
    """Absolute start datetime of the tournament (required for scheduling)."""

    tournament_end: Optional[datetime] = None
    """Optional hard deadline by which all matches must finish."""

    # Daily operating window (applied per day if tournament spans multiple days)
    daily_start_time: time = field(default_factory=lambda: time(9, 0))
    """Earliest time a match may begin each day."""

    daily_end_time: time = field(default_factory=lambda: time(18, 0))
    """Latest time a match may end each day."""

    # Parallelism
    max_parallel_matches: int = 1
    """Maximum simultaneous matches (usually == number of venues)."""

    # Scheduling strategy
    scheduling_strategy: str = "PARALLEL"
    """
    Strategy for assigning matches to venues:
    - SEQUENTIAL: one venue, matches one-after-another with changeover gaps.
    - PARALLEL: multiple venues, assign each match to the earliest-free venue
                while respecting participant rest constraints.
    - EARLIEST_AVAILABLE: try all venues for each match and pick the earliest
                          possible global start time.
    """

    allow_unresolved_scheduling: bool = True
    """
    If True, matches with known participants but unmet dependencies are
    placed in the unscheduled list (not an error). If False, treat them
    as a conflict.
    """

    # Multi-day scheduling
    allow_multi_day: bool = True
    """Whether matches may be distributed across multiple calendar days."""

    max_days: int = 30
    """Hard upper limit on the number of days used when allow_multi_day=True."""

    # Participant availability windows (participant_id -> list of (start_dt, end_dt))
    participant_availability: Optional[Dict[int, List[Tuple[datetime, datetime]]]] = None
    """Optional mapping of participant_id to allowed time windows."""

    def validate(self) -> None:
        """Raise ValueError for obviously invalid configurations."""
        if self.match_duration_minutes <= 0:
            raise ValueError("match_duration_minutes must be > 0.")
        if self.changeover_minutes < 0:
            raise ValueError("changeover_minutes cannot be negative.")
        if self.min_rest_minutes < 0:
            raise ValueError("min_rest_minutes cannot be negative.")
        if self.tournament_start is None:
            raise ValueError("tournament_start must be set before scheduling.")
        if self.daily_start_time >= self.daily_end_time:
            raise ValueError("daily_start_time must be before daily_end_time.")
        if self.tournament_end is not None and self.tournament_end <= self.tournament_start:
            raise ValueError("tournament_end must be after tournament_start.")
        valid_strategies = {"SEQUENTIAL", "PARALLEL", "EARLIEST_AVAILABLE"}
        if self.scheduling_strategy not in valid_strategies:
            raise ValueError(
                f"scheduling_strategy '{self.scheduling_strategy}' is unknown. "
                f"Must be one of: {sorted(valid_strategies)}."
            )

    @classmethod
    def from_sport(cls, sport, **overrides) -> "SchedulingRules":
        """Create SchedulingRules seeded from a sport's defaults.

        Args:
            sport: A BaseSport instance providing default_match_duration_minutes
                   and default_rest_minutes.
            **overrides: Any SchedulingRules field values that override sport defaults.

        Returns:
            A SchedulingRules instance with sport defaults applied where not overridden.
        """
        defaults = {
            "match_duration_minutes": sport.default_match_duration_minutes,
            "min_rest_minutes": sport.default_rest_minutes,
        }
        defaults.update(overrides)
        return cls(**defaults)

    def to_dict(self) -> Dict[str, Any]:
        """Serialize SchedulingRules to a dict."""
        return {
            "matchDurationMinutes": self.match_duration_minutes,
            "changeoverMinutes": self.changeover_minutes,
            "minRestMinutes": self.min_rest_minutes,
            "tournamentStart": self.tournament_start.isoformat() if self.tournament_start else None,
            "tournamentEnd": self.tournament_end.isoformat() if self.tournament_end else None,
            "dailyStartTime": self.daily_start_time.isoformat(),
            "dailyEndTime": self.daily_end_time.isoformat(),
            "maxParallelMatches": self.max_parallel_matches,
            "schedulingStrategy": self.scheduling_strategy,
            "allowUnresolvedScheduling": self.allow_unresolved_scheduling,
            "allowMultiDay": self.allow_multi_day,
            "maxDays": self.max_days,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "SchedulingRules":
        """Deserialize SchedulingRules from a dict."""
        raw_start = data.get("tournamentStart", data.get("tournament_start"))
        raw_end = data.get("tournamentEnd", data.get("tournament_end"))
        raw_daily_start = data.get("dailyStartTime", data.get("daily_start_time", "09:00:00"))
        raw_daily_end = data.get("dailyEndTime", data.get("daily_end_time", "18:00:00"))

        return cls(
            match_duration_minutes=data.get(
                "matchDurationMinutes", data.get("match_duration_minutes", 45)
            ),
            changeover_minutes=data.get(
                "changeoverMinutes", data.get("changeover_minutes", 10)
            ),
            min_rest_minutes=data.get(
                "minRestMinutes", data.get("min_rest_minutes", 30)
            ),
            tournament_start=datetime.fromisoformat(raw_start) if raw_start else None,
            tournament_end=datetime.fromisoformat(raw_end) if raw_end else None,
            daily_start_time=time.fromisoformat(raw_daily_start)
            if isinstance(raw_daily_start, str)
            else raw_daily_start,
            daily_end_time=time.fromisoformat(raw_daily_end)
            if isinstance(raw_daily_end, str)
            else raw_daily_end,
            max_parallel_matches=data.get(
                "maxParallelMatches", data.get("max_parallel_matches", 1)
            ),
            scheduling_strategy=data.get(
                "schedulingStrategy", data.get("scheduling_strategy", "PARALLEL")
            ),
            allow_unresolved_scheduling=data.get(
                "allowUnresolvedScheduling", data.get("allow_unresolved_scheduling", True)
            ),
            allow_multi_day=data.get(
                "allowMultiDay", data.get("allow_multi_day", True)
            ),
            max_days=data.get("maxDays", data.get("max_days", 30)),
        )
