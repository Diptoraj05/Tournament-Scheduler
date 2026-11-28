"""Group Stage + Knockout tournament format implementation."""

from typing import List, Dict, Optional, Set, Any
from python_engine.formats.base_format import BaseFormat
from python_engine.models.enums import (
    BracketType,
    MatchStatus,
    TournamentFormat,
    TournamentStatus,
    TieBreakMethod,
)
from python_engine.models.tournament import Tournament
from python_engine.models.group import Group
from python_engine.models.round import Round
from python_engine.models.match import Match
from python_engine.models.standing import Standing
from python_engine.models.participant import Participant
from python_engine.sports.registry import sport_registry


class GroupKnockout(BaseFormat):
    """Two-stage tournament: independent Round Robin groups followed by Single Elimination knockout."""

    def __init__(self):
        super().__init__()

    # =========================================================================
    # GROUP CREATION & ROUND-ROBIN GENERATION
    # =========================================================================

    def generate_groups(self, tournament: Tournament) -> List[Group]:
        """Distribute participants into groups using deterministic snake seeding."""
        num_groups = tournament.rules.number_of_groups
        qualifiers_per_group = tournament.rules.qualifiers_per_group

        if num_groups <= 0:
            raise ValueError("numberOfGroups must be greater than 0 for GROUP_KNOCKOUT.")
        if qualifiers_per_group <= 0:
            raise ValueError("qualifiersPerGroup must be greater than 0 for GROUP_KNOCKOUT.")

        participants = tournament.participants
        if len(participants) < num_groups:
            raise ValueError(
                f"Not enough participants ({len(participants)}) for {num_groups} groups."
            )

        seen_ids: Set[int] = set()
        for p in participants:
            if p is None or p.id in seen_ids:
                raise ValueError("Duplicate or null participant detected.")
            seen_ids.add(p.id)

        min_group_size = len(participants) // num_groups
        if min_group_size < 2:
            raise ValueError(
                f"Each group must have at least 2 participants (got min group size {min_group_size})."
            )
        if qualifiers_per_group > min_group_size:
            raise ValueError(
                f"qualifiersPerGroup ({qualifiers_per_group}) cannot exceed smallest group size ({min_group_size})."
            )
        if num_groups * qualifiers_per_group < 2:
            raise ValueError("Total qualifying participants must be at least 2.")

        seeded = self.seed_participants(tournament)

        groups: List[Group] = []
        for i in range(num_groups):
            group_label = chr(ord("A") + i) if i < 26 else str(i + 1)
            groups.append(Group(group_id=i + 1, group_name=f"Group {group_label}"))

        group_idx = 0
        direction = 1
        for p in seeded:
            groups[group_idx].add_participant(p)
            if direction == 1:
                if group_idx == num_groups - 1:
                    direction = -1
                else:
                    group_idx += 1
            else:
                if group_idx == 0:
                    direction = 1
                else:
                    group_idx -= 1

        return groups

    @staticmethod
    def generate_round_robin_rounds(
        input_participants: List[Participant],
        tournament_id: int,
        starting_round_id: int,
        starting_match_id: int,
        round_name_prefix: str,
        bracket_type: BracketType = BracketType.GROUP_STAGE,
    ) -> List[Round]:
        """Generate Round Robin rounds using the circle method, handling odd counts with BYEs."""
        participants: List[Optional[Participant]] = list(input_participants)
        count = len(participants)
        if count < 2:
            return []

        if count % 2 != 0:
            participants.append(None)
            count += 1

        num_rounds = count - 1
        matches_per_round = count // 2
        next_match_id = starting_match_id
        rounds: List[Round] = []

        for round_num in range(1, num_rounds + 1):
            round_obj = Round(
                round_id=starting_round_id + round_num - 1,
                tournament_id=tournament_id,
                round_number=round_num,
                round_name=f"{round_name_prefix}{round_num}",
                bracket_type=bracket_type,
            )

            for i in range(matches_per_round):
                p1 = participants[i]
                p2 = participants[count - 1 - i]

                match = Match(
                    match_id=next_match_id,
                    round_id=round_obj.round_id,
                    match_number=i + 1,
                    participant1_id=p1.id if p1 is not None else -1,
                    participant2_id=p2.id if p2 is not None else -1,
                    bracket_type=bracket_type,
                )

                if p1 is None and p2 is not None:
                    match.winner_id = p2.id
                    match.status = MatchStatus.COMPLETED
                elif p1 is not None and p2 is None:
                    match.winner_id = p1.id
                    match.status = MatchStatus.COMPLETED

                round_obj.add_match(match)
                next_match_id += 1

            rounds.append(round_obj)

            # Rotate all except index 0
            last = participants.pop()
            participants.insert(1, last)

        return rounds

    def generate_knockout_from_seeded(
        self,
        seeded_participants: List[Participant],
        tournament_id: int,
        starting_round_id: int,
        starting_match_id: int,
        round_name_prefix: str = "Knockout ",
    ) -> List[Round]:
        """Generate a Single Elimination bracket from pre-seeded participants."""
        count = len(seeded_participants)
        if count < 2:
            return []

        bracket_size = self.next_power_of_two(count)
        seed_positions = self.generate_seed_positions(bracket_size)

        bracket_slots: List[Optional[Participant]] = [None] * bracket_size
        for i, seed in enumerate(seed_positions):
            if seed <= count:
                bracket_slots[i] = seeded_participants[seed - 1]

        num_rounds = 0
        temp = bracket_size
        while temp > 1:
            temp //= 2
            num_rounds += 1

        first_name = (
            f"{round_name_prefix}Final"
            if (round_name_prefix and num_rounds == 1)
            else f"{round_name_prefix}Round 1"
        )
        first_round = Round(
            round_id=starting_round_id,
            tournament_id=tournament_id,
            round_number=1,
            round_name=first_name,
            bracket_type=BracketType.MAIN,
        )

        next_match_id = starting_match_id
        rounds: List[Round] = []

        for i in range(0, bracket_size, 2):
            p1 = bracket_slots[i]
            p2 = bracket_slots[i + 1]
            match = Match(
                match_id=next_match_id,
                round_id=first_round.round_id,
                match_number=(i // 2) + 1,
                participant1_id=p1.id if p1 is not None else -1,
                participant2_id=p2.id if p2 is not None else -1,
                bracket_type=BracketType.MAIN,
            )

            if p1 is not None and p2 is None:
                match.winner_id = p1.id
                match.status = MatchStatus.COMPLETED
            elif p1 is None and p2 is not None:
                match.winner_id = p2.id
                match.status = MatchStatus.COMPLETED

            first_round.add_match(match)
            next_match_id += 1

        rounds.append(first_round)

        matches_in_prev = bracket_size // 2
        for round_num in range(2, num_rounds + 1):
            round_name = (
                f"{round_name_prefix}Final"
                if round_num == num_rounds
                else f"{round_name_prefix}Round {round_num}"
            )
            round_obj = Round(
                round_id=starting_round_id + round_num - 1,
                tournament_id=tournament_id,
                round_number=round_num,
                round_name=round_name,
                bracket_type=BracketType.MAIN,
            )
            matches_in_curr = matches_in_prev // 2
            first_prev_match = next_match_id - matches_in_prev

            for i in range(matches_in_curr):
                match = Match(
                    match_id=next_match_id,
                    round_id=round_obj.round_id,
                    match_number=i + 1,
                    source_match1_id=first_prev_match + (i * 2),
                    source_match2_id=first_prev_match + (i * 2) + 1,
                    bracket_type=BracketType.MAIN,
                )
                round_obj.add_match(match)
                next_match_id += 1

            rounds.append(round_obj)
            matches_in_prev = matches_in_curr

        # Propagate BYE winners
        for r in rounds:
            for m in r.matches:
                if m.status == MatchStatus.COMPLETED and m.winner_id != -1:
                    self._propagate_winner(rounds, m.match_id, m.winner_id)

        return rounds

    @staticmethod
    def _propagate_winner(rounds: List[Round], completed_match_id: int, winner_id: int) -> None:
        for r in rounds:
            for m in r.matches:
                if m.source_match1_id == completed_match_id:
                    m.participant1_id = winner_id
                if m.source_match2_id == completed_match_id:
                    m.participant2_id = winner_id

    # =========================================================================
    # BASEFORMAT INTERFACE
    # =========================================================================

    def generate_fixtures(self, tournament: Tournament) -> List[Round]:
        """Generate group stage fixtures and initialize per-group standings."""
        groups = self.generate_groups(tournament)
        tournament.groups.clear()
        tournament.rounds.clear()

        next_round_id = 1
        next_match_id = 1

        for group in groups:
            group_rounds = self.generate_round_robin_rounds(
                group.participants,
                tournament.tournament_id,
                next_round_id,
                next_match_id,
                f"{group.group_name} - Round ",
            )
            for r in group_rounds:
                group.add_round(r)
                next_round_id += 1
                next_match_id += len(r.matches)

            for p in group.participants:
                group.add_standing(Standing(p.id))

            tournament.add_group(group)

        # Knockout rounds live in tournament.rounds and are generated once group stage completes
        return []

    @staticmethod
    def sport_allows_draws(sport_name: str) -> bool:
        if sport_registry.has(sport_name):
            return sport_registry.get(sport_name).allows_draws_by_nature
        normalized = "".join(c for c in sport_name.lower() if c.isalnum())
        return normalized in {"football", "soccer", "hockey", "fieldhockey", "icehockey"}

    def is_group_stage_complete(self, tournament: Tournament) -> bool:
        if not tournament.groups:
            return False
        for g in tournament.groups:
            if not g.rounds:
                return False
            for r in g.rounds:
                for m in r.matches:
                    if m.status not in (MatchStatus.COMPLETED, MatchStatus.CANCELLED):
                        return False
        return True

    def qualify_participants(self, tournament: Tournament) -> List[Participant]:
        """Select and cross-seed qualifying participants once group stage is complete."""
        if not self.is_group_stage_complete(tournament):
            return []

        q = tournament.rules.qualifiers_per_group
        if q <= 0:
            return []

        self.update_standings(tournament)

        num_groups = len(tournament.groups)
        if num_groups * q < 2:
            return []

        group_qualifiers: List[List[Participant]] = []
        seen_ids: Set[int] = set()

        for g in tournament.groups:
            if len(g.standings) < q:
                return []
            tier_list: List[Participant] = []
            for rank_idx in range(q):
                pid = g.standings[rank_idx].participant_id
                p = tournament.find_participant_by_id(pid)
                if p is None or pid in seen_ids:
                    return []
                seen_ids.add(pid)
                tier_list.append(p)
            group_qualifiers.append(tier_list)

        total_qualifiers = num_groups * q
        bracket_size = self.next_power_of_two(total_qualifiers)
        seed_positions = self.generate_seed_positions(bracket_size)

        tiers = [list(range(num_groups)) for _ in range(q)]

        if num_groups > 1 and q > 1:
            def has_same_group_r1(candidate_tiers: List[List[int]]) -> bool:
                seed_to_group: List[int] = []
                for rank_idx in range(q):
                    for g_idx in candidate_tiers[rank_idx]:
                        seed_to_group.append(g_idx)
                for i in range(0, bracket_size, 2):
                    s1 = seed_positions[i]
                    s2 = seed_positions[i + 1]
                    if s1 <= total_qualifiers and s2 <= total_qualifiers:
                        if seed_to_group[s1 - 1] == seed_to_group[s2 - 1]:
                            return True
                return False

            if has_same_group_r1(tiers):
                for shift in range(1, num_groups):
                    shifted = [list(tiers[0])]
                    for rank_idx in range(1, q):
                        shifted.append(
                            [tiers[rank_idx][(g_idx + shift * rank_idx) % num_groups] for g_idx in range(num_groups)]
                        )
                    if not has_same_group_r1(shifted):
                        tiers = shifted
                        break

        qualified: List[Participant] = []
        for rank_idx in range(q):
            for g_idx in tiers[rank_idx]:
                qualified.append(group_qualifiers[g_idx][rank_idx])

        return qualified

    def generate_knockout_stage(self, tournament: Tournament) -> List[Round]:
        """Generate the knockout bracket once the group stage is complete."""
        if not self.is_group_stage_complete(tournament):
            raise ValueError("Cannot generate knockout stage before all group matches are completed.")
        if tournament.rounds:
            raise ValueError("Knockout stage has already been generated.")

        qualified = self.qualify_participants(tournament)
        if len(qualified) < 2:
            raise ValueError("At least 2 qualified participants are required for knockout stage.")

        max_round_id = 0
        max_match_id = 0
        for g in tournament.groups:
            for r in g.rounds:
                max_round_id = max(max_round_id, r.round_id)
                for m in r.matches:
                    max_match_id = max(max_match_id, m.match_id)

        ko_rounds = self.generate_knockout_from_seeded(
            qualified,
            tournament.tournament_id,
            max_round_id + 1,
            max_match_id + 1,
            "Knockout ",
        )
        tournament.rounds.extend(ko_rounds)
        return ko_rounds

    def generate_next_round(self, tournament: Tournament) -> Optional[Round]:
        """Generate knockout stage if group stage is complete and knockout hasn't started."""
        if not tournament.rounds and self.is_group_stage_complete(tournament):
            ko_rounds = self.generate_knockout_stage(tournament)
            return ko_rounds[0] if ko_rounds else None
        return None

    def record_result(
        self,
        tournament: Tournament,
        match_id: int,
        winner_id: int,
        loser_id: Optional[int] = None,
        is_draw: bool = False,
        **kwargs,
    ) -> bool:
        """Record a match result in either a group stage match or a knockout stage match."""
        # 1. Check group stage matches
        for g in tournament.groups:
            for r in g.rounds:
                match = r.find_match_by_id(match_id)
                if match is not None:
                    if match.status in (MatchStatus.COMPLETED, MatchStatus.CANCELLED):
                        return False
                    if match.participant1_id == -1 or match.participant2_id == -1:
                        return False

                    if is_draw:
                        if not self.sport_allows_draws(tournament.sport):
                            return False
                        match.winner_id = -1
                    else:
                        if winner_id not in (match.participant1_id, match.participant2_id):
                            return False
                        match.winner_id = winner_id

                    match.status = MatchStatus.COMPLETED
                    match.score_data["p1_score"] = int(kwargs.get("p1_score", 0))
                    match.score_data["p2_score"] = int(kwargs.get("p2_score", 0))
                    if "score_summary" in kwargs:
                        match.score_data["score_summary"] = str(kwargs["score_summary"])

                    self.update_standings(tournament)

                    # Automatically generate knockout bracket once all group matches finish
                    if not tournament.rounds and self.is_group_stage_complete(tournament):
                        self.generate_knockout_stage(tournament)
                    return True

        # 2. Check knockout stage matches
        for r in tournament.rounds:
            match = r.find_match_by_id(match_id)
            if match is not None:
                if is_draw or winner_id not in (match.participant1_id, match.participant2_id):
                    return False
                if match.status in (MatchStatus.COMPLETED, MatchStatus.CANCELLED):
                    return False
                if match.participant1_id == -1 or match.participant2_id == -1:
                    return False

                match.winner_id = winner_id
                match.status = MatchStatus.COMPLETED
                match.score_data["p1_score"] = int(kwargs.get("p1_score", 0))
                match.score_data["p2_score"] = int(kwargs.get("p2_score", 0))
                match.is_draw = False
                if "score_summary" in kwargs:
                    match.score_data["score_summary"] = str(kwargs["score_summary"])

                self._propagate_winner(tournament.rounds, match_id, winner_id)
                return True

        return False

    def update_standings(self, tournament: Tournament) -> None:
        """Recompute and sort per-group standings from completed group matches."""
        win_pts = tournament.rules.points_for_win
        draw_pts = tournament.rules.points_for_draw

        for g in tournament.groups:
            standings_map: Dict[int, Standing] = {
                p.id: Standing(p.id) for p in g.participants
            }
            for r in g.rounds:
                for m in r.matches:
                    if m.status != MatchStatus.COMPLETED:
                        continue
                    p1 = m.participant1_id
                    p2 = m.participant2_id
                    if p1 == -1 or p2 == -1:
                        continue
                    s1 = standings_map.get(p1)
                    s2 = standings_map.get(p2)
                    if s1 is None or s2 is None:
                        continue

                    s1.add_points(m.score_data.get("p1_score", 0), m.score_data.get("p2_score", 0))
                    s2.add_points(m.score_data.get("p2_score", 0), m.score_data.get("p1_score", 0))

                    if m.winner_id == -1:
                        s1.record_draw(draw_pts, opponent_id=p2)
                        s2.record_draw(draw_pts, opponent_id=p1)
                    elif m.winner_id == p1:
                        s1.add_games(1, 0)
                        s2.add_games(0, 1)
                        s1.record_win(win_pts, opponent_id=p2)
                        s2.record_loss(opponent_id=p1)
                    elif m.winner_id == p2:
                        s1.add_games(0, 1)
                        s2.add_games(1, 0)
                        s2.record_win(win_pts, opponent_id=p1)
                        s1.record_loss(opponent_id=p2)

            g.standings = list(standings_map.values())
            self._sort_standing_list(g.standings, tournament.rules.tie_break_method)

    @staticmethod
    def _sort_standing_list(standings: List[Standing], tie_break: TieBreakMethod) -> None:
        if not standings:
            return
        standings.sort(key=lambda s: (-s.points, s.participant_id))

        group_start = 0
        n = len(standings)
        while group_start < n:
            group_end = group_start + 1
            while group_end < n and standings[group_end].points == standings[group_start].points:
                group_end += 1
            if group_end - group_start <= 1:
                group_start = group_end
                continue

            tied = standings[group_start:group_end]
            if tie_break == TieBreakMethod.HEAD_TO_HEAD:
                h2h_scores: Dict[int, int] = {}
                for p in tied:
                    wins = sum(
                        1 for opp in tied
                        if opp.participant_id != p.participant_id
                        and p.get_head_to_head_wins(opp.participant_id) > 0
                    )
                    h2h_scores[p.participant_id] = wins
                tied.sort(
                    key=lambda s: (
                        -h2h_scores[s.participant_id],
                        -s.game_difference,
                        -s.point_difference,
                        s.participant_id,
                    )
                )
            elif tie_break == TieBreakMethod.GAME_DIFFERENCE:
                tied.sort(key=lambda s: (-s.game_difference, -s.point_difference, s.participant_id))
            elif tie_break == TieBreakMethod.POINT_DIFFERENCE:
                tied.sort(key=lambda s: (-s.point_difference, -s.game_difference, s.participant_id))
            elif tie_break == TieBreakMethod.TOTAL_POINTS:
                tied.sort(key=lambda s: (-s.points_scored, -s.game_difference, s.participant_id))

            standings[group_start:group_end] = tied
            group_start = group_end

    def is_complete(self, tournament: Tournament) -> bool:
        """Complete only when group stage is done AND knockout final is completed."""
        if not self.is_group_stage_complete(tournament):
            return False
        if not tournament.rounds:
            return False
        final_round = tournament.rounds[-1]
        if len(final_round.matches) != 1:
            return False
        return final_round.matches[0].status == MatchStatus.COMPLETED

    def get_winner_id(self, tournament: Tournament) -> int:
        if not self.is_complete(tournament):
            return -1
        return tournament.rounds[-1].matches[0].winner_id
