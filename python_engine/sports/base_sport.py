"""BaseSport abstraction and match validation result models."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Dict, Any, Optional


@dataclass
class MatchValidationResult:
    """Encapsulates the outcome of validating and interpreting a sport-specific match score."""
    is_valid: bool
    winner_id: int = -1
    loser_id: int = -1
    is_draw: bool = False
    p1_score: int = 0
    p2_score: int = 0
    summary: str = ""
    error_message: str = ""
    details: Dict[str, Any] = field(default_factory=dict)


class BaseSport(ABC):
    """Abstract base class for all sport-specific rule configurations and scoring validators.

    The architecture decouples:
    - What the sport allows (rules of the game, valid scoring increments, natural draws)
    - From what the competition format permits (whether draws are acceptable or if a winner must be forced).
    """

    @property
    @abstractmethod
    def sport_name(self) -> str:
        """Name of the sport (e.g. 'Badminton', 'Football')."""
        pass

    @property
    @abstractmethod
    def default_match_duration_minutes(self) -> int:
        """Standard duration of a match in minutes (used for scheduling)."""
        pass

    @property
    @abstractmethod
    def default_rest_minutes(self) -> int:
        """Recommended minimum rest between matches in minutes."""
        pass

    @property
    @abstractmethod
    def allows_draws_by_nature(self) -> bool:
        """Whether this sport's fundamental rules permit a draw in standard regulation play."""
        pass

    @abstractmethod
    def validate_and_interpret_score(
        self,
        participant1_id: int,
        participant2_id: int,
        score_data: Dict[str, Any],
        allow_draws: bool = True,
    ) -> MatchValidationResult:
        """Validate the score payload and determine the match outcome.

        Args:
            participant1_id: ID of the first participant.
            participant2_id: ID of the second participant.
            score_data: Dictionary containing the structured scores.
            allow_draws: Whether the competition format accepts draws (e.g. True in league/Swiss, False in knockout).

        Returns:
            MatchValidationResult indicating validity, winner, loser, is_draw, and summary.
        """
        pass

    def get_configuration(self) -> Dict[str, Any]:
        """Return a dictionary of the sport's default rules and configuration properties."""
        return {
            "sportName": self.sport_name,
            "defaultMatchDurationMinutes": self.default_match_duration_minutes,
            "defaultRestMinutes": self.default_rest_minutes,
            "allowsDrawsByNature": self.allows_draws_by_nature,
        }

    def __repr__(self) -> str:
        return f"<{self.__class__.__name__} sport='{self.sport_name}'>"
