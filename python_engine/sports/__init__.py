"""Sport-specific rule configurations and scoring engines."""

from python_engine.sports.base_sport import BaseSport, MatchValidationResult
from python_engine.sports.registry import SportRegistry, sport_registry
from python_engine.sports.badminton import Badminton
from python_engine.sports.football import Football
from python_engine.sports.cricket import Cricket
from python_engine.sports.tennis import Tennis
from python_engine.sports.table_tennis import TableTennis
from python_engine.sports.basketball import Basketball
from python_engine.sports.hockey import Hockey

__all__ = [
    "BaseSport",
    "MatchValidationResult",
    "SportRegistry",
    "sport_registry",
    "Badminton",
    "Football",
    "Cricket",
    "Tennis",
    "TableTennis",
    "Basketball",
    "Hockey",
]
