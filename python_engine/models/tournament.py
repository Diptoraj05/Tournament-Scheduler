"""Tournament aggregate root mirroring C++ Tournament.h."""

from typing import List, Optional, Dict, Any
from python_engine.models.enums import TournamentStatus
from python_engine.models.participant import Participant
from python_engine.models.tournament_rules import TournamentRules
from python_engine.models.round import Round
from python_engine.models.match import Match
from python_engine.models.standing import Standing
from python_engine.models.group import Group


class Tournament:
    """Aggregate root managing the lifecycle of an entire tournament competition."""

    def __init__(
        self,
        tournament_id: int,
        name: str,
        sport: str,
        category: str,
        rules: TournamentRules,
        status: TournamentStatus = TournamentStatus.DRAFT,
    ):
        self.tournament_id = int(tournament_id)
        self.name = str(name)
        self.sport = str(sport)
        self.category = str(category)
        self.rules = rules
        self.status = (
            status if isinstance(status, TournamentStatus) else TournamentStatus(status)
        )

        self.participants: List[Participant] = []
        self.rounds: List[Round] = []
        self.standings: List[Standing] = []
        self.groups: List[Group] = []

    # C++ compatibility getters
    @property
    def id(self) -> int:
        return self.tournament_id

    @property
    def tournamentId(self) -> int:
        return self.tournament_id

    def add_participant(self, participant: Participant) -> None:
        """Add participant, validating non-null and preventing duplicate IDs."""
        if participant is None:
            return
        if self.find_participant_by_id(participant.id) is not None:
            raise ValueError(f"Participant with ID {participant.id} is already registered.")
        self.participants.append(participant)

    def find_participant_by_id(self, participant_id: int) -> Optional[Participant]:
        for p in self.participants:
            if p.id == participant_id:
                return p
        return None

    def add_round(self, round_obj: Round) -> None:
        self.rounds.append(round_obj)

    def add_group(self, group: Group) -> None:
        self.groups.append(group)

    def find_match_by_id(self, match_id: int) -> Optional[Match]:
        """Find match across all rounds."""
        for r in self.rounds:
            m = r.find_match_by_id(match_id)
            if m is not None:
                return m
        for g in self.groups:
            for r in g.rounds:
                m = r.find_match_by_id(match_id)
                if m is not None:
                    return m
        return None

    def find_standing_by_participant_id(self, participant_id: int) -> Optional[Standing]:
        for s in self.standings:
            if s.participant_id == participant_id:
                return s
        return None

    def get_all_matches(self) -> List[Match]:
        matches: List[Match] = []
        for r in self.rounds:
            matches.extend(r.matches)
        for g in self.groups:
            for r in g.rounds:
                matches.extend(r.matches)
        return matches

    def to_dict(self) -> Dict[str, Any]:
        """Serialize complete tournament graph to dictionary."""
        return {
            "tournamentId": self.tournament_id,
            "name": self.name,
            "sport": self.sport,
            "category": self.category,
            "status": self.status.value,
            "rules": self.rules.to_dict(),
            "participants": [p.to_dict() for p in self.participants],
            "rounds": [r.to_dict() for r in self.rounds],
            "standings": [s.to_dict() for s in self.standings],
            "groups": [g.to_dict() for g in self.groups],
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Tournament":
        """Deserialize complete tournament graph from dictionary."""
        rules = TournamentRules.from_dict(data.get("rules", {}))
        t = cls(
            tournament_id=data.get("tournamentId", data.get("tournament_id", 0)),
            name=data.get("name", ""),
            sport=data.get("sport", ""),
            category=data.get("category", ""),
            rules=rules,
            status=TournamentStatus(data.get("status", TournamentStatus.DRAFT.value)),
        )
        for p_data in data.get("participants", []):
            t.add_participant(Participant.from_dict(p_data))
        for r_data in data.get("rounds", []):
            t.add_round(Round.from_dict(r_data))
        for s_data in data.get("standings", []):
            t.standings.append(Standing.from_dict(s_data))
        for g_data in data.get("groups", []):
            t.add_group(Group.from_dict(g_data))
        return t

    def __repr__(self) -> str:
        return (
            f"<Tournament #{self.tournament_id} '{self.name}' ({self.sport}) - "
            f"{len(self.participants)} participants, {len(self.rounds)} rounds, status={self.status.value}>"
        )
