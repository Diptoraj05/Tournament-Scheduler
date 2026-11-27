"""Participant data models mirroring C++ Participant.h, Player.h, Team.h."""

from abc import ABC, abstractmethod
from typing import List, Dict, Any
from python_engine.models.enums import ParticipantType


class Participant(ABC):
    """Abstract base class for all tournament participants."""

    def __init__(self, id: int, name: str, participant_type: ParticipantType):
        self.id = int(id)
        self.name = str(name)
        self.participant_type = participant_type

    @property
    def type(self) -> ParticipantType:
        """Alias matching C++ getType()."""
        return self.participant_type

    @abstractmethod
    def get_ranking_value(self) -> float:
        """Returns numeric ranking value used for seeding."""
        pass

    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary suitable for JSON serialization."""
        return {
            "id": self.id,
            "name": self.name,
            "type": self.participant_type.value,
            "rankingValue": self.get_ranking_value(),
        }

    @staticmethod
    def from_dict(data: Dict[str, Any]) -> "Participant":
        """Deserialize from dictionary."""
        ptype = data.get("type", "PLAYER")
        if ptype == ParticipantType.PLAYER.value or ptype == "PLAYER":
            return Player(
                id=data["id"],
                name=data["name"],
                ranking=data.get("ranking", int(data.get("rankingValue", 0))),
                rating=float(data.get("rating", 0.0)),
            )
        elif ptype == ParticipantType.TEAM.value or ptype == "TEAM":
            return Team(
                id=data["id"],
                name=data["name"],
                member_ids=data.get("memberIds", data.get("member_ids", [])),
            )
        raise ValueError(f"Unknown participant type: {ptype}")

    def __repr__(self) -> str:
        return f"<{self.__class__.__name__} id={self.id} name='{self.name}'>"


class Player(Participant):
    """Individual player participant."""

    def __init__(self, id: int, name: str, ranking: int, rating: float = 0.0):
        super().__init__(id, name, ParticipantType.PLAYER)
        self.ranking = int(ranking)
        self.rating = float(rating)

    def get_ranking_value(self) -> float:
        return float(self.ranking)

    def to_dict(self) -> Dict[str, Any]:
        base = super().to_dict()
        base.update({
            "ranking": self.ranking,
            "rating": self.rating,
        })
        return base


class Team(Participant):
    """Team participant consisting of multiple member player IDs."""

    def __init__(self, id: int, name: str, member_ids: List[int] = None):
        super().__init__(id, name, ParticipantType.TEAM)
        self.member_ids = [int(m) for m in (member_ids or [])]

    def get_ranking_value(self) -> float:
        # Default ranking value for team matches C++ Team.h returning 0
        return 0.0

    def to_dict(self) -> Dict[str, Any]:
        base = super().to_dict()
        base.update({
            "memberIds": list(self.member_ids),
        })
        return base
