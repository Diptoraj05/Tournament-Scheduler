"""Standing data model mirroring and extending C++ Standing.h."""

from typing import Dict, List, Any


class Standing:
    """Tracks a participant's score, wins, losses, tie-break metrics, and history."""

    def __init__(self, participant_id: int):
        self.participant_id = int(participant_id)
        self.matches_played: int = 0
        self.wins: int = 0
        self.losses: int = 0
        self.draws: int = 0
        self.points: float = 0.0

        # Games / sets tracking (e.g. Badminton, Tennis)
        self.games_won: int = 0
        self.games_lost: int = 0

        # Detailed points / goals tracking
        self.points_scored: int = 0
        self.points_conceded: int = 0

        # Head to head win counters: opponent_id -> count of wins against them
        self.head_to_head_wins: Dict[int, int] = {}

        # Opponents list and BYE tracking (essential for Swiss System)
        self.opponents_played: List[int] = []
        self.bye_count: int = 0

        # Swiss tiebreak metrics
        self.buchholz_score: float = 0.0
        self.sonneborn_berger_score: float = 0.0

    # C++ compatibility getters
    @property
    def participantId(self) -> int:
        return self.participant_id

    @property
    def matchesPlayed(self) -> int:
        return self.matches_played

    @property
    def gamesWon(self) -> int:
        return self.games_won

    @property
    def gamesLost(self) -> int:
        return self.games_lost

    @property
    def pointsScored(self) -> int:
        return self.points_scored

    @property
    def pointsConceded(self) -> int:
        return self.points_conceded

    @property
    def game_difference(self) -> int:
        """Games won minus games lost."""
        return self.games_won - self.games_lost

    @property
    def gameDifference(self) -> int:
        return self.game_difference

    @property
    def point_difference(self) -> int:
        """Points scored minus points conceded."""
        return self.points_scored - self.points_conceded

    @property
    def pointDifference(self) -> int:
        return self.point_difference

    def record_win(self, points: float = 1.0, opponent_id: int = -1) -> None:
        """Record a victory."""
        self.matches_played += 1
        self.wins += 1
        self.points += float(points)
        if opponent_id != -1:
            self.opponents_played.append(opponent_id)
            self.record_head_to_head_win(opponent_id)

    def record_loss(self, opponent_id: int = -1) -> None:
        """Record a defeat."""
        self.matches_played += 1
        self.losses += 1
        if opponent_id != -1:
            self.opponents_played.append(opponent_id)

    def record_draw(self, points: float = 0.5, opponent_id: int = -1) -> None:
        """Record a draw (e.g. in Football or Swiss chess)."""
        self.matches_played += 1
        self.draws += 1
        self.points += float(points)
        if opponent_id != -1:
            self.opponents_played.append(opponent_id)

    def record_bye(self, points: float = 1.0, count_as_match: bool = False) -> None:
        """Record a tournament BYE. BYEs do not count as actual played matches by default."""
        if count_as_match:
            self.matches_played += 1
        self.wins += 1
        self.bye_count += 1
        self.points += float(points)

    def add_games(self, won: int, lost: int) -> None:
        self.games_won += int(won)
        self.games_lost += int(lost)

    def add_points(self, scored: int, conceded: int) -> None:
        self.points_scored += int(scored)
        self.points_conceded += int(conceded)

    def record_head_to_head_win(self, opponent_id: int) -> None:
        self.head_to_head_wins[opponent_id] = self.head_to_head_wins.get(opponent_id, 0) + 1

    def get_head_to_head_wins(self, opponent_id: int) -> int:
        return self.head_to_head_wins.get(opponent_id, 0)

    def has_played_against(self, opponent_id: int) -> bool:
        return opponent_id in self.opponents_played

    def to_dict(self) -> Dict[str, Any]:
        """Serialize standing to dict matching C++ schema with extensions."""
        return {
            "participantId": self.participant_id,
            "matchesPlayed": self.matches_played,
            "wins": self.wins,
            "losses": self.losses,
            "draws": self.draws,
            "points": self.points,
            "gamesWon": self.games_won,
            "gamesLost": self.games_lost,
            "pointsScored": self.points_scored,
            "pointsConceded": self.points_conceded,
            "gameDifference": self.game_difference,
            "pointDifference": self.point_difference,
            "headToHeadWins": {str(k): v for k, v in self.head_to_head_wins.items()},
            "opponentsPlayed": list(self.opponents_played),
            "byeCount": self.bye_count,
            "buchholzScore": self.buchholz_score,
            "sonnebornBergerScore": self.sonneborn_berger_score,
        }

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "Standing":
        """Deserialize standing from dict."""
        pid = data.get("participantId", data.get("participant_id", 0))
        standing = cls(pid)
        standing.matches_played = data.get("matchesPlayed", data.get("matches_played", 0))
        standing.wins = data.get("wins", 0)
        standing.losses = data.get("losses", 0)
        standing.draws = data.get("draws", 0)
        standing.points = float(data.get("points", 0.0))
        standing.games_won = data.get("gamesWon", data.get("games_won", 0))
        standing.games_lost = data.get("gamesLost", data.get("games_lost", 0))
        standing.points_scored = data.get("pointsScored", data.get("points_scored", 0))
        standing.points_conceded = data.get("pointsConceded", data.get("points_conceded", 0))
        standing.bye_count = data.get("byeCount", data.get("bye_count", 0))
        standing.buchholz_score = float(data.get("buchholzScore", data.get("buchholz_score", 0.0)))
        standing.sonneborn_berger_score = float(
            data.get("sonnebornBergerScore", data.get("sonneborn_berger_score", 0.0))
        )
        raw_h2h = data.get("headToHeadWins", data.get("head_to_head_wins", {}))
        standing.head_to_head_wins = {int(k): int(v) for k, v in raw_h2h.items()}
        standing.opponents_played = [
            int(x) for x in data.get("opponentsPlayed", data.get("opponents_played", []))
        ]
        return standing

    def __repr__(self) -> str:
        return (
            f"<Standing P={self.participant_id}: M={self.matches_played} "
            f"W={self.wins} L={self.losses} D={self.draws} Pts={self.points}>"
        )
