"""Abstract base class and contract for all tournament format algorithms."""

from abc import ABC, abstractmethod
from typing import List, Optional
from python_engine.models.tournament import Tournament
from python_engine.models.round import Round
from python_engine.models.match import Match, MatchStatus
from python_engine.models.participant import Participant


class BaseFormat(ABC):
    """Abstract base class for tournament format generators and progression controllers."""

    @abstractmethod
    def generate_fixtures(self, tournament: Tournament) -> List[Round]:
        """Generate the complete or initial round fixtures for the tournament.

        Args:
            tournament: The Tournament aggregate root containing participants and rules.

        Returns:
            A list of Round objects populated with Match objects.
        """
        pass

    @abstractmethod
    def record_result(
        self,
        tournament: Tournament,
        match_id: int,
        winner_id: int,
        loser_id: Optional[int] = None,
        **kwargs,
    ) -> bool:
        """Record the outcome of a match and trigger bracket progression.

        Args:
            tournament: The Tournament aggregate root.
            match_id: The ID of the match to complete.
            winner_id: The participant ID of the victor.
            loser_id: Optional participant ID of the defeated party.
            **kwargs: Extra sport-specific score or match data.

        Returns:
            True if the result was recorded and progression applied; False otherwise.
        """
        pass

    @abstractmethod
    def update_standings(self, tournament: Tournament) -> None:
        """Calculate and update participant standings based on completed matches."""
        pass

    def is_complete(self, tournament: Tournament) -> bool:
        """Check if all matches in all rounds of the tournament have concluded."""
        all_matches = tournament.get_all_matches()
        if not all_matches:
            return False
        return all(m.status == MatchStatus.COMPLETED for m in all_matches)

    def generate_next_round(self, tournament: Tournament) -> Optional[Round]:
        """Generate the next round for formats that operate round-by-round (e.g. Swiss). Default returns None."""
        return None

    def get_next_matches(self, tournament: Tournament) -> List[Match]:
        """Return matches that are ready to be played (both participants assigned and not completed)."""
        return [m for m in tournament.get_all_matches() if m.is_ready()]

    # Reusable algorithmic helpers matching C++ conventions
    @staticmethod
    def next_power_of_two(n: int) -> int:
        """Calculate the smallest power of 2 greater than or equal to n."""
        power = 1
        while power < n:
            power *= 2
        return power

    @staticmethod
    def seed_participants(tournament: Tournament) -> List[Participant]:
        """Seed participants ascending by numeric ranking (lower ranking = higher seed)."""
        seeded = list(tournament.participants)
        seeded.sort(key=lambda p: p.get_ranking_value())
        return seeded

    @staticmethod
    def generate_seed_positions(bracket_size: int) -> List[int]:
        """Generate standard seed pairing positions for a power-of-two bracket (e.g. [1, 4, 2, 3])."""
        positions = [1, 2]
        current_size = 2
        while current_size < bracket_size:
            next_size = current_size * 2
            new_positions = []
            for seed in positions:
                new_positions.append(seed)
                new_positions.append(next_size + 1 - seed)
            positions = new_positions
            current_size = next_size
        return positions
