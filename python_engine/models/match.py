"""Match data model mirroring and extending C++ Match.h."""

from typing import Optional, Dict, Any
from python_engine.models.enums import MatchStatus, BracketType


class Match:
    """Represents a scheduled, pending, or completed match between two participants."""

    def __init__(
        self,
        match_id: int,
        round_id: int,
        match_number: int,
        participant1_id: int = -1,
        participant2_id: int = -1,
        source_match1_id: int = -1,
        source_match2_id: int = -1,
        winner_id: int = -1,
        loser_id: int = -1,
        status: MatchStatus = MatchStatus.PENDING,
        bracket_type: BracketType = BracketType.MAIN,
        winner_destination_match_id: int = -1,
        loser_destination_match_id: int = -1,
        loser_destination_slot: int = 1,
        is_bye: bool = False,
        score_data: Optional[Dict[str, Any]] = None,
    ):
        self.match_id = int(match_id)
        self.round_id = int(round_id)
        self.match_number = int(match_number)

        # -1 indicates unassigned participant or BYE slot, matching C++
        self.participant1_id = int(participant1_id)
        self.participant2_id = int(participant2_id)

        # Source dependency match IDs
        self.source_match1_id = int(source_match1_id)
        self.source_match2_id = int(source_match2_id)

        # Result tracking
        self.winner_id = int(winner_id)
        self.loser_id = int(loser_id)
        self.status = status if isinstance(status, MatchStatus) else MatchStatus(status)

        # Bracket tracking for Double Elimination / Swiss
        self.bracket_type = (
            bracket_type if isinstance(bracket_type, BracketType) else BracketType(bracket_type)
        )
        self.winner_destination_match_id = int(winner_destination_match_id)
        self.loser_destination_match_id = int(loser_destination_match_id)
        self.loser_destination_slot = int(loser_destination_slot)
        self.is_bye = bool(is_bye)

        # Sport-specific score payload (e.g. game scores, set details, goals)
        self.score_data: Dict[str, Any] = dict(score_data or {})

    # Compatibility properties matching C++ getters
    @property
    def id(self) -> int:
        return self.match_id

    @property
    def matchId(self) -> int:
        return self.match_id

    @property
    def roundId(self) -> int:
        return self.round_id

    @property
    def matchNumber(self) -> int:
        return self.match_number

    @property
    def participant1Id(self) -> int:
        return self.participant1_id

    @participant1Id.setter
    def participant1Id(self, value: int):
        self.participant1_id = int(value)

    @property
    def participant2Id(self) -> int:
        return self.participant2_id

    @participant2Id.setter
    def participant2Id(self, value: int):
        self.participant2_id = int(value)

    @property
    def sourceMatch1Id(self) -> int:
        return self.source_match1_id

    @sourceMatch1Id.setter
    def sourceMatch1Id(self, value: int):
        self.source_match1_id = int(value)

    @property
    def sourceMatch2Id(self) -> int:
        return self.source_match2_id

    @sourceMatch2Id.setter
    def sourceMatch2Id(self, value: int):
        self.source_match2_id = int(value)

    @property
    def winnerId(self) -> int:
        return self.winner_id

    @winnerId.setter
    def winnerId(self, value: int):
        self.winner_id = int(value)

    @property
    def loserId(self) -> int:
        return self.loser_id

    @loserId.setter
    def loserId(self, value: int):
        self.loser_id = int(value)

    def is_completed(self) -> bool:
        return self.status == MatchStatus.COMPLETED

    def is_ready(self) -> bool:
        """True if both participants are known and match is not yet completed."""
        return (
            self.participant1_id != -1
            and self.participant2_id != -1
            and self.status != MatchStatus.COMPLETED
        )

    def has_participant(self, participant_id: int) -> bool:
        return (
            self.participant1_id == participant_id
            or self.participant2_id == participant_id
        )

    def get_opponent_of(self, participant_id: int) -> int:
        """Returns the opponent's ID, or -1 if participant is not in match."""
        if self.participant1_id == participant_id:
            return self.participant2_id
        elif self.participant2_id == participant_id:
            return self.participant1_id
        return -1

    def to_dict(self) -> Dict[str, Any]:
        """Serialize match to dict matching C++ JSON schema with camelCase keys."""
        return {
            "matchId": self.match_id,
            "roundId": self.round_id,
            "matchNumber": self.match_number,
            "participant1Id": self.participant1_id,
            "participant2Id": self.participant2_id,
            "sourceMatch1Id": self.source_match1_id,
            "sourceMatch2Id": self.source_match2_id,
            "winnerId": self.winner_id,
            "loserId": self.loser_id,
            "status": self.status.value,
            "bracketType": self.bracket_type.value,
            "winnerDestinationMatchId": self.winner_destination_match_id,
            "loserDestinationMatchId": self.loser_destination_match_id,
            "loserDestinationSlot": self.loser_destination_slot,
            "isBye": self.is_bye,
            "scoreData": self.score_data,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Match":
        """Deserialize from dictionary with backward-compatibility for snake_case and camelCase."""
        return cls(
            match_id=data.get("matchId", data.get("match_id", 0)),
            round_id=data.get("roundId", data.get("round_id", 0)),
            match_number=data.get("matchNumber", data.get("match_number", 0)),
            participant1_id=data.get("participant1Id", data.get("participant1_id", -1)),
            participant2_id=data.get("participant2Id", data.get("participant2_id", -1)),
            source_match1_id=data.get("sourceMatch1Id", data.get("source_match1_id", -1)),
            source_match2_id=data.get("sourceMatch2Id", data.get("source_match2_id", -1)),
            winner_id=data.get("winnerId", data.get("winner_id", -1)),
            loser_id=data.get("loserId", data.get("loser_id", -1)),
            status=MatchStatus(data.get("status", MatchStatus.PENDING.value)),
            bracket_type=BracketType(data.get("bracketType", data.get("bracket_type", BracketType.MAIN.value))),
            winner_destination_match_id=data.get(
                "winnerDestinationMatchId", data.get("winner_destination_match_id", -1)
            ),
            loser_destination_match_id=data.get(
                "loserDestinationMatchId", data.get("loser_destination_match_id", -1)
            ),
            loser_destination_slot=data.get(
                "loserDestinationSlot", data.get("loser_destination_slot", 1)
            ),
            is_bye=data.get("isBye", data.get("is_bye", False)),
            score_data=data.get("scoreData", data.get("score_data", {})),
        )

    def __repr__(self) -> str:
        p1 = "BYE" if self.participant1_id == -1 else str(self.participant1_id)
        p2 = "BYE" if self.participant2_id == -1 else str(self.participant2_id)
        return f"<Match #{self.match_number} (id={self.match_id}, R={self.round_id}): {p1} vs {p2} [{self.status.value}]>"
