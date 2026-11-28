"""Unified Tournament Engine facade orchestrating formats, standings, and validations."""

from typing import Dict, List, Optional, Any
from python_engine.models.enums import (
    TournamentFormat,
    TournamentStatus,
    TieBreakMethod,
)
from python_engine.models.tournament import Tournament
from python_engine.models.round import Round
from python_engine.models.standing import Standing
from python_engine.models.match import Match
from python_engine.formats.base_format import BaseFormat
from python_engine.formats.double_elimination import DoubleElimination
from python_engine.formats.swiss import SwissSystem
from python_engine.formats.group_knockout import GroupKnockout
from python_engine.sports.registry import sport_registry


class TournamentEngine:
    """Core engine orchestrating tournament lifecycle, format delegation, and standings."""

    def __init__(self):
        self._format_registry: Dict[TournamentFormat, BaseFormat] = {
            TournamentFormat.DOUBLE_ELIMINATION: DoubleElimination(),
            TournamentFormat.SWISS: SwissSystem(),
            TournamentFormat.GROUP_KNOCKOUT: GroupKnockout(),
        }

    def register_format(self, format_type: TournamentFormat, format_instance: BaseFormat) -> None:
        """Register a format handler."""
        if not isinstance(format_instance, BaseFormat):
            raise TypeError("Format handler must inherit from BaseFormat")
        self._format_registry[format_type] = format_instance

    def get_format(self, format_type: TournamentFormat) -> BaseFormat:
        """Retrieve format handler by tournament format enum."""
        if format_type not in self._format_registry:
            raise KeyError(f"No format algorithm registered for {format_type.value}")
        return self._format_registry[format_type]

    def validate_tournament(self, tournament: Tournament) -> None:
        """Validate tournament integrity before fixture generation."""
        if len(tournament.participants) < 2:
            raise ValueError("A tournament must have at least 2 participants.")

        # Check for duplicate participant IDs
        seen_ids = set()
        for p in tournament.participants:
            if p.id in seen_ids:
                raise ValueError(f"Duplicate participant ID detected: {p.id}")
            seen_ids.add(p.id)

    def initialize_standings(self, tournament: Tournament) -> None:
        """Initialize empty standings for all participants in the tournament."""
        tournament.standings.clear()
        for p in tournament.participants:
            tournament.standings.append(Standing(p.id))

    def generate_fixtures(self, tournament: Tournament) -> List[Round]:
        """Generate fixtures for the given tournament using its configured format."""
        self.validate_tournament(tournament)

        fmt = self.get_format(tournament.rules.format)
        rounds = fmt.generate_fixtures(tournament)
        tournament.rounds = rounds

        # Initialize standings
        self.initialize_standings(tournament)
        fmt.update_standings(tournament)
        self.sort_standings(tournament)
        tournament.status = TournamentStatus.ONGOING
        return rounds

    def generate_next_round(self, tournament: Tournament) -> Optional[Round]:
        """Generate the next round for round-by-round tournament formats (e.g. Swiss)."""
        fmt = self.get_format(tournament.rules.format)
        return fmt.generate_next_round(tournament)

    def record_result(
        self,
        tournament: Tournament,
        match_id: int,
        winner_id: int = -1,
        loser_id: Optional[int] = None,
        is_draw: bool = False,
        score_data: Optional[Dict[str, Any]] = None,
        **kwargs,
    ) -> bool:
        """Record the outcome of a match and update tournament state.

        If score_data is provided, validates and interprets the scores using the
        registered sport rules before recording the outcome.
        """
        if score_data is None and "score_data" in kwargs:
            score_data = kwargs.pop("score_data")

        # Validate with sport-specific rules if score_data is supplied
        if score_data:
            sport_name = tournament.sport
            if sport_registry.has(sport_name):
                sport = sport_registry.get(sport_name)
                match = tournament.find_match_by_id(match_id)
                if match is None:
                    return False

                # Competition format determines whether regulation draws are acceptable
                is_group_match = any(
                    r.find_match_by_id(match_id) is not None
                    for g in tournament.groups
                    for r in g.rounds
                )
                format_allows_draws = (
                    tournament.rules.format in (
                        TournamentFormat.ROUND_ROBIN,
                        TournamentFormat.SWISS,
                    )
                    or (
                        tournament.rules.format == TournamentFormat.GROUP_KNOCKOUT
                        and is_group_match
                        and sport.allows_draws_by_nature
                    )
                )
                allow_draws = kwargs.pop("allow_draws", format_allows_draws)

                val_result = sport.validate_and_interpret_score(
                    match.participant1_id,
                    match.participant2_id,
                    score_data,
                    allow_draws=allow_draws,
                )
                if not val_result.is_valid:
                    raise ValueError(f"Invalid {sport_name} score: {val_result.error_message}")

                winner_id = val_result.winner_id
                loser_id = val_result.loser_id
                is_draw = val_result.is_draw
                kwargs["p1_score"] = val_result.p1_score
                kwargs["p2_score"] = val_result.p2_score
                kwargs["score_summary"] = val_result.summary
                kwargs.update(val_result.details)

        fmt = self.get_format(tournament.rules.format)
        success = fmt.record_result(
            tournament, match_id, winner_id, loser_id=loser_id, is_draw=is_draw, **kwargs
        )
        if success:
            fmt.update_standings(tournament)
            self.sort_standings(tournament)
            if fmt.is_complete(tournament):
                tournament.status = TournamentStatus.COMPLETED
        return success

    def sort_standings(self, tournament: Tournament) -> None:
        """Sort tournament standings based on tournament rules tiebreak method.

        Strictly replicates C++ TournamentEngine::sortStandings logic with
        deterministic tiebreak cascades.
        """
        standings = tournament.standings
        if not standings:
            return

        tie_break = tournament.rules.tie_break_method

        # Step 1: Primary sort by points descending
        standings.sort(key=lambda s: (-s.points, s.participant_id))

        # Step 2: Resolve equal-point clusters
        group_start = 0
        n = len(standings)

        while group_start < n:
            group_end = group_start + 1
            while group_end < n and standings[group_end].points == standings[group_start].points:
                group_end += 1

            if group_end - group_start <= 1:
                group_start = group_end
                continue

            tied_cluster = standings[group_start:group_end]

            if tie_break == TieBreakMethod.HEAD_TO_HEAD:
                # Pre-calculate head-to-head points within the tied cluster
                h2h_scores = {}
                for participant in tied_cluster:
                    pid = participant.participant_id
                    h2h_wins = 0
                    for opponent in tied_cluster:
                        oid = opponent.participant_id
                        if pid == oid:
                            continue
                        if participant.get_head_to_head_wins(oid) > 0:
                            h2h_wins += 1
                    h2h_scores[pid] = h2h_wins

                tied_cluster.sort(
                    key=lambda s: (
                        -h2h_scores[s.participant_id],
                        -s.game_difference,
                        -s.point_difference,
                        s.participant_id,
                    )
                )

            elif tie_break == TieBreakMethod.GAME_DIFFERENCE:
                tied_cluster.sort(
                    key=lambda s: (
                        -s.game_difference,
                        -s.point_difference,
                        s.participant_id,
                    )
                )

            elif tie_break == TieBreakMethod.POINT_DIFFERENCE:
                tied_cluster.sort(
                    key=lambda s: (
                        -s.point_difference,
                        -s.game_difference,
                        s.participant_id,
                    )
                )

            elif tie_break == TieBreakMethod.TOTAL_POINTS:
                tied_cluster.sort(
                    key=lambda s: (
                        -s.points_scored,
                        -s.game_difference,
                        s.participant_id,
                    )
                )

            elif tie_break == TieBreakMethod.BUCHHOLZ:
                tied_cluster.sort(
                    key=lambda s: (
                        -s.buchholz_score,
                        -s.point_difference,
                        s.participant_id,
                    )
                )

            elif tie_break == TieBreakMethod.SONNEBORN_BERGER:
                tied_cluster.sort(
                    key=lambda s: (
                        -s.sonneborn_berger_score,
                        -s.point_difference,
                        s.participant_id,
                    )
                )

            standings[group_start:group_end] = tied_cluster
            group_start = group_end
