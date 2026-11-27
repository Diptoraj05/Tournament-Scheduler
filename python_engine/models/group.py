"""Group data model mirroring C++ Group.h."""

from typing import List, Optional, Dict, Any
from python_engine.models.participant import Participant
from python_engine.models.round import Round
from python_engine.models.standing import Standing


class Group:
    """Represents a round-robin group in a multi-stage tournament."""

    def __init__(self, group_id: int, group_name: str):
        self.group_id = int(group_id)
        self.group_name = str(group_name)
        self.participants: List[Participant] = []
        self.rounds: List[Round] = []
        self.standings: List[Standing] = []

    # C++ compatibility getters
    @property
    def groupId(self) -> int:
        return self.group_id

    @property
    def groupName(self) -> str:
        return self.group_name

    def add_participant(self, participant: Participant) -> None:
        if participant is not None:
            self.participants.append(participant)

    def add_round(self, round_obj: Round) -> None:
        self.rounds.append(round_obj)

    def add_standing(self, standing: Standing) -> None:
        self.standings.append(standing)

    def find_participant_by_id(self, participant_id: int) -> Optional[Participant]:
        for p in self.participants:
            if p.id == participant_id:
                return p
        return None

    def find_standing_by_participant_id(self, participant_id: int) -> Optional[Standing]:
        for s in self.standings:
            if s.participant_id == participant_id:
                return s
        return None

    def to_dict(self) -> Dict[str, Any]:
        return {
            "groupId": self.group_id,
            "groupName": self.group_name,
            "participants": [p.to_dict() for p in self.participants],
            "rounds": [r.to_dict() for r in self.rounds],
            "standings": [s.to_dict() for s in self.standings],
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Group":
        group = cls(
            group_id=data.get("groupId", data.get("group_id", 0)),
            group_name=data.get("groupName", data.get("group_name", "")),
        )
        for p_data in data.get("participants", []):
            group.add_participant(Participant.from_dict(p_data))
        for r_data in data.get("rounds", []):
            group.add_round(Round.from_dict(r_data))
        for s_data in data.get("standings", []):
            group.add_standing(Standing.from_dict(s_data))
        return group

    def __repr__(self) -> str:
        return f"<Group id={self.group_id} '{self.group_name}' ({len(self.participants)} participants)>"
