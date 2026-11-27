"""Central Sport Registry managing supported sports and extensibility."""

from typing import Dict, List, Optional
from python_engine.sports.base_sport import BaseSport
from python_engine.sports.badminton import Badminton
from python_engine.sports.football import Football
from python_engine.sports.cricket import Cricket
from python_engine.sports.tennis import Tennis
from python_engine.sports.table_tennis import TableTennis
from python_engine.sports.basketball import Basketball
from python_engine.sports.hockey import Hockey


class SportRegistry:
    """Central registry and factory for all sport rule configurations."""

    def __init__(self):
        self._sports: Dict[str, BaseSport] = {}
        self._register_default_sports()

    def _normalize_name(self, name: str) -> str:
        """Normalize sport name for case and punctuation-insensitive lookup."""
        return "".join(c for c in name.lower() if c.isalnum())

    def _register_default_sports(self) -> None:
        """Register the 7 core built-in sports."""
        self.register(Badminton())
        self.register(Football())
        self.register(Cricket())
        self.register(Tennis())
        self.register(TableTennis())
        self.register(Basketball())
        self.register(Hockey())

    def register(self, sport: BaseSport) -> None:
        """Register a new sport configuration."""
        if not isinstance(sport, BaseSport):
            raise TypeError("Sport configuration must inherit from BaseSport.")
        normalized = self._normalize_name(sport.sport_name)
        self._sports[normalized] = sport

    def get(self, sport_name: str) -> BaseSport:
        """Retrieve sport configuration by name (case-insensitive)."""
        normalized = self._normalize_name(sport_name)
        if normalized not in self._sports:
            available = ", ".join(self.list_sports())
            raise KeyError(
                f"Sport '{sport_name}' is not registered in the SportRegistry. Available: {available}"
            )
        return self._sports[normalized]

    def has(self, sport_name: str) -> bool:
        """Check if a sport is registered."""
        return self._normalize_name(sport_name) in self._sports

    def list_sports(self) -> List[str]:
        """Return the list of all registered sport display names."""
        return [sport.sport_name for sport in self._sports.values()]


# Global singleton instance for convenient project-wide access
sport_registry = SportRegistry()
