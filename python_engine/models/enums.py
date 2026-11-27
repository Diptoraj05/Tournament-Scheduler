"""Enumeration definitions aligned with the C++ domain models."""

from enum import Enum


class ParticipantType(str, Enum):
    """Type of tournament participant."""
    PLAYER = "PLAYER"
    TEAM = "TEAM"


class MatchStatus(str, Enum):
    """Lifecycle status of an individual match."""
    PENDING = "PENDING"
    SCHEDULED = "SCHEDULED"
    LIVE = "LIVE"
    COMPLETED = "COMPLETED"
    POSTPONED = "POSTPONED"
    CANCELLED = "CANCELLED"


class TournamentFormat(str, Enum):
    """Supported tournament competition formats."""
    SINGLE_ELIMINATION = "SINGLE_ELIMINATION"
    ROUND_ROBIN = "ROUND_ROBIN"
    GROUP_KNOCKOUT = "GROUP_KNOCKOUT"
    DOUBLE_ELIMINATION = "DOUBLE_ELIMINATION"
    SWISS = "SWISS"


class MatchFormat(str, Enum):
    """Match length format."""
    BEST_OF_1 = "BEST_OF_1"
    BEST_OF_3 = "BEST_OF_3"
    BEST_OF_5 = "BEST_OF_5"


class SeedingMethod(str, Enum):
    """Strategy for placing participants into bracket positions."""
    RANKING = "RANKING"
    MANUAL = "MANUAL"
    RANDOM = "RANDOM"
    HYBRID = "HYBRID"


class ByePolicy(str, Enum):
    """Policy for awarding BYEs when participant count is not a power of 2."""
    HIGHEST_SEEDS = "HIGHEST_SEEDS"
    RANDOM = "RANDOM"
    BALANCED = "BALANCED"


class TieBreakMethod(str, Enum):
    """Method for resolving ties in standings."""
    HEAD_TO_HEAD = "HEAD_TO_HEAD"
    GAME_DIFFERENCE = "GAME_DIFFERENCE"
    POINT_DIFFERENCE = "POINT_DIFFERENCE"
    TOTAL_POINTS = "TOTAL_POINTS"
    BUCHHOLZ = "BUCHHOLZ"
    SONNEBORN_BERGER = "SONNEBORN_BERGER"


class TournamentStatus(str, Enum):
    """Overall status of a tournament."""
    DRAFT = "DRAFT"
    REGISTRATION_OPEN = "REGISTRATION_OPEN"
    REGISTRATION_CLOSED = "REGISTRATION_CLOSED"
    ONGOING = "ONGOING"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class BracketType(str, Enum):
    """Bracket subdivision for complex formats like Double Elimination."""
    MAIN = "MAIN"
    WINNERS_BRACKET = "WINNERS_BRACKET"
    LOSERS_BRACKET = "LOSERS_BRACKET"
    GRAND_FINAL = "GRAND_FINAL"
    RESET_FINAL = "RESET_FINAL"
    SWISS = "SWISS"
    ROUND_ROBIN = "ROUND_ROBIN"
    GROUP_STAGE = "GROUP_STAGE"
