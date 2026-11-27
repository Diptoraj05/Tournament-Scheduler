"""Round data model mirroring C++ Round.h."""

from typing import List, Optional, Dict, Any
from python_engine.models.match import Match
from python_engine.models.enums import BracketType


class Round:
    """Represents a round within a tournament or group containing multiple matches."""

    def __init__(
        self,
        round_id: int,
        tournament_id: int,
        round_number: int,
        round_name: str,
        bracket_type: BracketType = BracketType.MAIN,
    ):
        self.round_id = int(round_id)
        self.tournament_id = int(tournament_id)
        self.round_number = int(round_number)
        self.round_name = str(round_name)
        self.bracket_type = (
            bracket_type if isinstance(bracket_type, BracketType) else BracketType(bracket_type)
        )
        self.matches: List[Match] = []

    # Compatibility properties matching C++ getters
    @property
    def id(self) -> int:
        return self.round_id

    @property
    def roundId(self) -> int:
        return self.round_id

    @property
    def tournamentId(self) -> int:
        return self.tournament_id

    @property
    def roundNumber(self) -> int:
        return self.round_number

    @property
    def roundName(self) -> str:
        return self.round_name

    def add_match(self, match: Match) -> None:
        """Add a match to this round."""
        self.matches.append(match)

    def find_match_by_id(self, match_id: int) -> Optional[Match]:
        """Find match by id; matches C++ Round::findMatchById."""
        for m in self.matches:
            if m.match_id == match_id:
                return m
        return None

    def is_completed(self) -> bool:
        """True if all matches in this round are completed."""
        return len(self.matches) > 0 and all(m.is_completed() for m in self.matches)

    def to_dict(self) -> Dict[str, Any]:
        """Serialize round to dictionary."""
        return {
            "roundId": self.round_id,
            "tournamentId": self.tournament_id,
            "roundNumber": self.round_number,
            "roundName": self.round_name,
            "bracketType": self.bracket_type.value,
            "matches": [m.to_dict() for m in self.matches],
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Round":
        """Deserialize round from dictionary."""
        round_obj = cls(
            round_id=data.get("roundId", data.get("round_id", 0)),
            tournament_id=data.get("tournamentId", data.get("tournament_id", 0)),
            round_number=data.get("roundNumber", data.get("round_number", 0)),
            round_name=data.get("roundName", data.get("round_name", "")),
            bracket_type=BracketType(
                data.get("bracketType", data.get("bracket_type", BracketType.MAIN.value))
            ),
        )
        for m_data in data.get("matches", []):
            round_obj.add_match(Match.from_dict(m_data))
        return round_obj

    def __repr__(self) -> str:
        return f"<Round #{self.round_number} '{self.round_name}' ({len(self.matches)} matches)>"
