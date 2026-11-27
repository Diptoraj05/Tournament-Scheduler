"""Venue and court resource models for match scheduling."""

from datetime import datetime, time
from typing import List, Tuple, Optional, Dict, Any


class Venue:
    """Represents a court, pitch, ground, or table where matches can be hosted."""

    def __init__(
        self,
        venue_id: int,
        name: str,
        court_number: int = 1,
        daily_start_time: time = time(9, 0),
        daily_end_time: time = time(18, 0),
        maintenance_windows: Optional[List[Tuple[datetime, datetime]]] = None,
    ):
        self.venue_id = int(venue_id)
        self.name = str(name)
        self.court_number = int(court_number)
        self.daily_start_time = daily_start_time
        self.daily_end_time = daily_end_time
        self.maintenance_windows: List[Tuple[datetime, datetime]] = list(maintenance_windows or [])

    @property
    def id(self) -> int:
        return self.venue_id

    def is_during_operating_hours(self, start_dt: datetime, end_dt: datetime) -> bool:
        """Check if start and end datetimes fall entirely within the venue's daily operating window."""
        if start_dt.date() != end_dt.date():
            # A match cannot span across midnight or multiple days
            return False

        start_t = start_dt.time()
        end_t = end_dt.time()

        return start_t >= self.daily_start_time and end_t <= self.daily_end_time

    def is_in_maintenance(self, start_dt: datetime, end_dt: datetime) -> bool:
        """Check if [start_dt, end_dt] intersects any scheduled maintenance window."""
        for m_start, m_end in self.maintenance_windows:
            # Overlap condition: start < m_end and end > m_start
            if start_dt < m_end and end_dt > m_start:
                return True
        return False

    def to_dict(self) -> Dict[str, Any]:
        """Serialize Venue to dictionary."""
        return {
            "venueId": self.venue_id,
            "name": self.name,
            "courtNumber": self.court_number,
            "dailyStartTime": self.daily_start_time.isoformat(),
            "dailyEndTime": self.daily_end_time.isoformat(),
            "maintenanceWindows": [
                [s.isoformat(), e.isoformat()] for s, e in self.maintenance_windows
            ],
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Venue":
        """Deserialize Venue from dictionary."""
        raw_start = data.get("dailyStartTime", data.get("daily_start_time", "09:00:00"))
        raw_end = data.get("dailyEndTime", data.get("daily_end_time", "18:00:00"))

        start_t = time.fromisoformat(raw_start) if isinstance(raw_start, str) else raw_start
        end_t = time.fromisoformat(raw_end) if isinstance(raw_end, str) else raw_end

        m_windows = []
        for w in data.get("maintenanceWindows", data.get("maintenance_windows", [])):
            if len(w) == 2:
                s = datetime.fromisoformat(w[0]) if isinstance(w[0], str) else w[0]
                e = datetime.fromisoformat(w[1]) if isinstance(w[1], str) else w[1]
                m_windows.append((s, e))

        return cls(
            venue_id=data.get("venueId", data.get("venue_id", 0)),
            name=data.get("name", "Venue"),
            court_number=data.get("courtNumber", data.get("court_number", 1)),
            daily_start_time=start_t,
            daily_end_time=end_t,
            maintenance_windows=m_windows,
        )

    def __repr__(self) -> str:
        return f"<Venue id={self.venue_id} '{self.name}' (Court #{self.court_number})>"
