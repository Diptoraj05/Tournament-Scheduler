"""Time slot and scheduled match models."""

from datetime import datetime, timedelta
from typing import Optional, Dict, Any


class TimeSlot:
    """Represents a discrete time interval booked on a specific venue."""

    def __init__(
        self,
        start_time: datetime,
        end_time: datetime,
        venue_id: int,
        match_id: Optional[int] = None,
    ):
        if end_time <= start_time:
            raise ValueError(f"Slot end_time ({end_time}) must be strictly after start_time ({start_time}).")
        self.start_time = start_time
        self.end_time = end_time
        self.venue_id = int(venue_id)
        self.match_id = match_id

    @property
    def duration_minutes(self) -> int:
        return int((self.end_time - self.start_time).total_seconds() // 60)

    def overlaps_with(self, other: "TimeSlot") -> bool:
        """Check if this time slot overlaps with another time slot."""
        return self.start_time < other.end_time and self.end_time > other.start_time

    def to_dict(self) -> Dict[str, Any]:
        return {
            "startTime": self.start_time.isoformat(),
            "endTime": self.end_time.isoformat(),
            "venueId": self.venue_id,
            "matchId": self.match_id,
            "durationMinutes": self.duration_minutes,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "TimeSlot":
        return cls(
            start_time=datetime.fromisoformat(data["startTime"]),
            end_time=datetime.fromisoformat(data["endTime"]),
            venue_id=data.get("venueId", data.get("venue_id", 0)),
            match_id=data.get("matchId", data.get("match_id")),
        )

    def __repr__(self) -> str:
        m_str = f"Match #{self.match_id}" if self.match_id else "Empty"
        return f"<TimeSlot Venue={self.venue_id}: {self.start_time.strftime('%Y-%m-%d %H:%M')} - {self.end_time.strftime('%H:%M')} [{m_str}]>"


class ScheduledMatch:
    """Represents a tournament match assigned to a concrete date, time, and venue."""

    def __init__(
        self,
        match_id: int,
        round_id: int,
        venue_id: int,
        venue_name: str,
        start_time: datetime,
        end_time: datetime,
        duration_minutes: int,
        participant1_id: int = -1,
        participant2_id: int = -1,
        status: str = "SCHEDULED",
    ):
        self.match_id = int(match_id)
        self.round_id = int(round_id)
        self.venue_id = int(venue_id)
        self.venue_name = str(venue_name)
        self.start_time = start_time
        self.end_time = end_time
        self.duration_minutes = int(duration_minutes)
        self.participant1_id = int(participant1_id)
        self.participant2_id = int(participant2_id)
        self.status = str(status)

    @property
    def slot(self) -> TimeSlot:
        return TimeSlot(self.start_time, self.end_time, self.venue_id, self.match_id)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "matchId": self.match_id,
            "roundId": self.round_id,
            "venueId": self.venue_id,
            "venueName": self.venue_name,
            "startTime": self.start_time.isoformat(),
            "endTime": self.end_time.isoformat(),
            "durationMinutes": self.duration_minutes,
            "participant1Id": self.participant1_id,
            "participant2Id": self.participant2_id,
            "status": self.status,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ScheduledMatch":
        return cls(
            match_id=data.get("matchId", data.get("match_id", 0)),
            round_id=data.get("roundId", data.get("round_id", 0)),
            venue_id=data.get("venueId", data.get("venue_id", 0)),
            venue_name=data.get("venueName", data.get("venue_name", "")),
            start_time=datetime.fromisoformat(data["startTime"]),
            end_time=datetime.fromisoformat(data["endTime"]),
            duration_minutes=data.get("durationMinutes", data.get("duration_minutes", 0)),
            participant1_id=data.get("participant1Id", data.get("participant1_id", -1)),
            participant2_id=data.get("participant2Id", data.get("participant2_id", -1)),
            status=data.get("status", "SCHEDULED"),
        )

    def __repr__(self) -> str:
        return (
            f"<ScheduledMatch #{self.match_id} (R={self.round_id}) on '{self.venue_name}': "
            f"{self.start_time.strftime('%Y-%m-%d %H:%M')} - {self.end_time.strftime('%H:%M')}>"
        )
