"""Double Elimination tournament format implementation.

A complete generic Double Elimination algorithm supporting:
- Winners' Bracket (WB) with power-of-two sizing and seeding.
- Losers' Bracket (LB) with alternating minor (intra-LB) and major (WB-drop) rounds.
- Cross-bracket inversion mapping to avoid immediate rematches.
- Strict two-loss elimination invariant (participants are eliminated ONLY on 2nd loss).
- Correct BYE propagation in both Winners' and Losers' brackets.
- Grand Final and optional Grand Final Reset when the Losers' bracket winner wins GF.
- Arbitrary participant counts (e.g. 4, 6, 8, 10, 16, or any N >= 2).
"""

from typing import List, Dict, Optional, Tuple, Set
from python_engine.formats.base_format import BaseFormat
from python_engine.models.enums import BracketType, MatchStatus, TournamentFormat
from python_engine.models.tournament import Tournament
from python_engine.models.round import Round
from python_engine.models.match import Match
from python_engine.models.standing import Standing
from python_engine.models.participant import Participant


class DoubleElimination(BaseFormat):
    """Generic Double Elimination tournament algorithm."""

    def __init__(self):
        super().__init__()

    # =========================================================================
    # FIXTURE GENERATION
    # =========================================================================

    def generate_fixtures(self, tournament: Tournament) -> List[Round]:
        """Generate the complete Double Elimination bracket structure.

        Args:
            tournament: Tournament aggregate root with participants and rules.

        Returns:
            List of Round objects for Winners' Bracket, Losers' Bracket, Grand Final,
            and optional Grand Final Reset.
        """
        participants = tournament.participants
        n = len(participants)
        if n < 2:
            return []

        # Step 1: Calculate power-of-two bracket size K and number of WB rounds W
        bracket_size = self.next_power_of_two(n)
        w = 0
        temp = bracket_size
        while temp > 1:
            temp //= 2
            w += 1

        # Step 2: Seed participants
        seeded_participants = self.seed_participants(tournament)
        seed_positions = self.generate_seed_positions(bracket_size)

        # Place seeded participants into initial bracket slots (None represents a BYE)
        bracket_slots: List[Optional[Participant]] = [None] * bracket_size
        for i in range(bracket_size):
            seed = seed_positions[i]
            if seed <= n:
                bracket_slots[i] = seeded_participants[seed - 1]

        rounds: List[Round] = []
        next_match_id = 1
        tournament_id = tournament.id

        # ---------------------------------------------------------------------
        # 1. BUILD WINNERS' BRACKET (W rounds)
        # ---------------------------------------------------------------------
        wb_rounds: List[Round] = []

        # WB Round 1
        wb_r1 = Round(
            round_id=1,
            tournament_id=tournament_id,
            round_number=1,
            round_name="Winners Round 1",
            bracket_type=BracketType.WINNERS_BRACKET,
        )

        for i in range(0, bracket_size, 2):
            match_num = (i // 2) + 1
            p1 = bracket_slots[i]
            p2 = bracket_slots[i + 1]

            p1_id = p1.id if p1 is not None else -1
            p2_id = p2.id if p2 is not None else -1

            match = Match(
                match_id=next_match_id,
                round_id=wb_r1.round_id,
                match_number=match_num,
                participant1_id=p1_id,
                participant2_id=p2_id,
                bracket_type=BracketType.WINNERS_BRACKET,
            )

            # Check for Round 1 BYE
            if p1_id != -1 and p2_id == -1:
                match.winner_id = p1_id
                match.status = MatchStatus.COMPLETED
                match.is_bye = True
            elif p1_id == -1 and p2_id != -1:
                match.winner_id = p2_id
                match.status = MatchStatus.COMPLETED
                match.is_bye = True
            elif p1_id == -1 and p2_id == -1:
                match.status = MatchStatus.COMPLETED
                match.is_bye = True

            wb_r1.add_match(match)
            next_match_id += 1

        wb_rounds.append(wb_r1)

        # WB Rounds 2 to W
        matches_in_prev_wb = bracket_size // 2
        for r_num in range(2, w + 1):
            matches_in_curr = matches_in_prev_wb // 2
            r_name = "Winners Final" if r_num == w else f"Winners Round {r_num}"
            wb_round = Round(
                round_id=r_num,
                tournament_id=tournament_id,
                round_number=r_num,
                round_name=r_name,
                bracket_type=BracketType.WINNERS_BRACKET,
            )

            prev_round_matches = wb_rounds[-1].matches
            for m_idx in range(matches_in_curr):
                m1 = prev_round_matches[m_idx * 2]
                m2 = prev_round_matches[m_idx * 2 + 1]

                match = Match(
                    match_id=next_match_id,
                    round_id=wb_round.round_id,
                    match_number=m_idx + 1,
                    source_match1_id=m1.match_id,
                    source_match2_id=m2.match_id,
                    bracket_type=BracketType.WINNERS_BRACKET,
                )
                m1.winner_destination_match_id = match.match_id
                m2.winner_destination_match_id = match.match_id

                wb_round.add_match(match)
                next_match_id += 1

            wb_rounds.append(wb_round)
            matches_in_prev_wb = matches_in_curr

        rounds.extend(wb_rounds)

        # ---------------------------------------------------------------------
        # 2. BUILD LOSERS' BRACKET (2 * (W - 1) rounds)
        # ---------------------------------------------------------------------
        lb_rounds: List[Round] = []
        total_lb_rounds = 2 * (w - 1)
        curr_round_id = w + 1

        # We construct LB rounds iteratively
        # Minor rounds (odd): winners of previous LB round play each other
        # Major rounds (even): winners of previous LB round play losers from WB
        for lb_r_num in range(1, total_lb_rounds + 1):
            r_name = "Losers Final" if lb_r_num == total_lb_rounds else f"Losers Round {lb_r_num}"
            lb_round = Round(
                round_id=curr_round_id,
                tournament_id=tournament_id,
                round_number=curr_round_id,
                round_name=r_name,
                bracket_type=BracketType.LOSERS_BRACKET,
            )

            # Determine number of matches in this LB round
            # Pattern of match counts per LB round for bracket size K:
            # lb_r_num: 1, 2, 3, 4, 5, 6, ...
            # match_count: K/4, K/4, K/8, K/8, K/16, K/16, ...
            k_level = (lb_r_num + 1) // 2
            match_count = bracket_size // (2 ** (k_level + 1))

            if lb_r_num == 1:
                # LB Round 1 (Minor): takes losers of WB Round 1
                wb_r1_matches = wb_rounds[0].matches
                for m_idx in range(match_count):
                    wb_m1 = wb_r1_matches[m_idx * 2]
                    wb_m2 = wb_r1_matches[m_idx * 2 + 1]

                    match = Match(
                        match_id=next_match_id,
                        round_id=lb_round.round_id,
                        match_number=m_idx + 1,
                        bracket_type=BracketType.LOSERS_BRACKET,
                    )
                    # Link WB1 losers to LB1
                    wb_m1.loser_destination_match_id = match.match_id
                    wb_m1.loser_destination_slot = 1
                    wb_m2.loser_destination_match_id = match.match_id
                    wb_m2.loser_destination_slot = 2

                    lb_round.add_match(match)
                    next_match_id += 1

            elif lb_r_num % 2 == 1:
                # Minor round (odd > 1): winners of previous LB round play each other
                prev_lb_matches = lb_rounds[-1].matches
                for m_idx in range(match_count):
                    lb_m1 = prev_lb_matches[m_idx * 2]
                    lb_m2 = prev_lb_matches[m_idx * 2 + 1]

                    match = Match(
                        match_id=next_match_id,
                        round_id=lb_round.round_id,
                        match_number=m_idx + 1,
                        source_match1_id=lb_m1.match_id,
                        source_match2_id=lb_m2.match_id,
                        bracket_type=BracketType.LOSERS_BRACKET,
                    )
                    lb_m1.winner_destination_match_id = match.match_id
                    lb_m2.winner_destination_match_id = match.match_id

                    lb_round.add_match(match)
                    next_match_id += 1

            else:
                # Major round (even): winners of previous LB round play losers from WB
                # Which WB round do losers drop from? WB round (lb_r_num // 2 + 1)
                wb_drop_round_idx = lb_r_num // 2  # 0-indexed: wb_rounds[1] for LB2, etc.
                wb_drop_matches = wb_rounds[wb_drop_round_idx].matches
                prev_lb_matches = lb_rounds[-1].matches

                # Rematch Avoidance Inversion:
                # To prevent participants who met in the upper bracket from immediately meeting again,
                # the dropping WB losers are mapped in reverse order to LB matches.
                for m_idx in range(match_count):
                    lb_prev_m = prev_lb_matches[m_idx]
                    wb_drop_m = wb_drop_matches[match_count - 1 - m_idx]

                    match = Match(
                        match_id=next_match_id,
                        round_id=lb_round.round_id,
                        match_number=m_idx + 1,
                        source_match1_id=lb_prev_m.match_id,  # slot 1 from LB winner
                        bracket_type=BracketType.LOSERS_BRACKET,
                    )
                    lb_prev_m.winner_destination_match_id = match.match_id
                    wb_drop_m.loser_destination_match_id = match.match_id
                    wb_drop_m.loser_destination_slot = 2  # slot 2 from WB loser

                    lb_round.add_match(match)
                    next_match_id += 1

            lb_rounds.append(lb_round)
            curr_round_id += 1

        rounds.extend(lb_rounds)

        # ---------------------------------------------------------------------
        # 3. BUILD GRAND FINAL AND OPTIONAL GRAND FINAL RESET
        # ---------------------------------------------------------------------
        wb_final_match = wb_rounds[-1].matches[0]
        lb_final_match = lb_rounds[-1].matches[0]

        # Grand Final
        gf_round = Round(
            round_id=curr_round_id,
            tournament_id=tournament_id,
            round_number=curr_round_id,
            round_name="Grand Final",
            bracket_type=BracketType.GRAND_FINAL,
        )
        gf_match = Match(
            match_id=next_match_id,
            round_id=gf_round.round_id,
            match_number=1,
            source_match1_id=wb_final_match.match_id,
            source_match2_id=lb_final_match.match_id,
            bracket_type=BracketType.GRAND_FINAL,
        )
        wb_final_match.winner_destination_match_id = gf_match.match_id
        lb_final_match.winner_destination_match_id = gf_match.match_id
        # WB Final loser drops into LB Final
        wb_final_match.loser_destination_match_id = lb_final_match.match_id
        wb_final_match.loser_destination_slot = 2

        gf_round.add_match(gf_match)
        rounds.append(gf_round)
        next_match_id += 1
        curr_round_id += 1

        # Grand Final Reset (conditional match if LB winner wins Grand Final)
        if tournament.rules.allow_grand_final_reset:
            reset_round = Round(
                round_id=curr_round_id,
                tournament_id=tournament_id,
                round_number=curr_round_id,
                round_name="Grand Final Reset",
                bracket_type=BracketType.RESET_FINAL,
            )
            reset_match = Match(
                match_id=next_match_id,
                round_id=reset_round.round_id,
                match_number=1,
                bracket_type=BracketType.RESET_FINAL,
            )
            reset_round.add_match(reset_match)
            rounds.append(reset_round)

        # ---------------------------------------------------------------------
        # 4. PROPAGATE INITIAL ROUND 1 BYES
        # ---------------------------------------------------------------------
        self._propagate_initial_byes(rounds)

        return rounds

    # =========================================================================
    # RESULT RECORDING & PROGRESSION
    # =========================================================================

    def _wire_destinations(self, tournament: Tournament) -> None:
        """Reconstruct winner and loser destination wiring and bracket types.

        Essential when tournament rounds were round-tripped through an external system
        (e.g., C++ engine) that stores only standard match fields without bracket-internal
        destination pointers.
        """
        wb_rounds = [r for r in tournament.rounds if "Winners" in r.round_name]
        lb_rounds = [r for r in tournament.rounds if "Losers" in r.round_name]
        gf_rounds = [r for r in tournament.rounds if r.round_name == "Grand Final"]
        reset_rounds = [r for r in tournament.rounds if r.round_name == "Grand Final Reset"]

        for r in wb_rounds:
            r.bracket_type = BracketType.WINNERS_BRACKET
            for m in r.matches:
                m.bracket_type = BracketType.WINNERS_BRACKET
        for r in lb_rounds:
            r.bracket_type = BracketType.LOSERS_BRACKET
            for m in r.matches:
                m.bracket_type = BracketType.LOSERS_BRACKET
        for r in gf_rounds:
            r.bracket_type = BracketType.GRAND_FINAL
            for m in r.matches:
                m.bracket_type = BracketType.GRAND_FINAL
        for r in reset_rounds:
            r.bracket_type = BracketType.RESET_FINAL
            for m in r.matches:
                m.bracket_type = BracketType.RESET_FINAL

        if not wb_rounds or not lb_rounds or not gf_rounds:
            return

        w = len(wb_rounds)
        # 1. WB winner progression
        for r_idx in range(w - 1):
            curr_matches = wb_rounds[r_idx].matches
            next_matches = wb_rounds[r_idx + 1].matches
            for m_idx in range(len(next_matches)):
                if m_idx * 2 < len(curr_matches):
                    curr_matches[m_idx * 2].winner_destination_match_id = next_matches[m_idx].match_id
                    next_matches[m_idx].source_match1_id = curr_matches[m_idx * 2].match_id
                if m_idx * 2 + 1 < len(curr_matches):
                    curr_matches[m_idx * 2 + 1].winner_destination_match_id = next_matches[m_idx].match_id
                    next_matches[m_idx].source_match2_id = curr_matches[m_idx * 2 + 1].match_id

        # 2. LB Round 1: takes losers from WB Round 1
        if lb_rounds and wb_rounds:
            wb_r1_matches = wb_rounds[0].matches
            lb_r1_matches = lb_rounds[0].matches
            for m_idx in range(len(lb_r1_matches)):
                if m_idx * 2 < len(wb_r1_matches):
                    wb_r1_matches[m_idx * 2].loser_destination_match_id = lb_r1_matches[m_idx].match_id
                    wb_r1_matches[m_idx * 2].loser_destination_slot = 1
                if m_idx * 2 + 1 < len(wb_r1_matches):
                    wb_r1_matches[m_idx * 2 + 1].loser_destination_match_id = lb_r1_matches[m_idx].match_id
                    wb_r1_matches[m_idx * 2 + 1].loser_destination_slot = 2

        # 3. Subsequent LB rounds
        for lb_idx, lb_r in enumerate(lb_rounds):
            lb_r_num = lb_idx + 1
            if lb_r_num == 1:
                continue
            if lb_r_num % 2 == 1:
                # Minor round (odd > 1): winners of previous LB round play each other
                prev_matches = lb_rounds[lb_idx - 1].matches
                for m_idx in range(len(lb_r.matches)):
                    if m_idx * 2 < len(prev_matches):
                        prev_matches[m_idx * 2].winner_destination_match_id = lb_r.matches[m_idx].match_id
                        lb_r.matches[m_idx].source_match1_id = prev_matches[m_idx * 2].match_id
                    if m_idx * 2 + 1 < len(prev_matches):
                        prev_matches[m_idx * 2 + 1].winner_destination_match_id = lb_r.matches[m_idx].match_id
                        lb_r.matches[m_idx].source_match2_id = prev_matches[m_idx * 2 + 1].match_id
            else:
                # Major round (even): winners of previous LB round play losers from WB
                wb_drop_round_idx = lb_r_num // 2
                if wb_drop_round_idx < len(wb_rounds):
                    wb_drop_matches = wb_rounds[wb_drop_round_idx].matches
                    prev_lb_matches = lb_rounds[lb_idx - 1].matches
                    match_count = len(lb_r.matches)
                    for m_idx in range(match_count):
                        if m_idx < len(prev_lb_matches):
                            prev_lb_matches[m_idx].winner_destination_match_id = lb_r.matches[m_idx].match_id
                            lb_r.matches[m_idx].source_match1_id = prev_lb_matches[m_idx].match_id
                        drop_idx = match_count - 1 - m_idx
                        if drop_idx < len(wb_drop_matches):
                            wb_drop_matches[drop_idx].loser_destination_match_id = lb_r.matches[m_idx].match_id
                            wb_drop_matches[drop_idx].loser_destination_slot = 2

        # 4. Grand Final and Reset Final
        wb_final_match = wb_rounds[-1].matches[0]
        lb_final_match = lb_rounds[-1].matches[0]
        gf_match = gf_rounds[0].matches[0]

        wb_final_match.winner_destination_match_id = gf_match.match_id
        lb_final_match.winner_destination_match_id = gf_match.match_id
        wb_final_match.loser_destination_match_id = lb_final_match.match_id
        wb_final_match.loser_destination_slot = 2

        gf_match.source_match1_id = wb_final_match.match_id
        gf_match.source_match2_id = lb_final_match.match_id

    def record_result(
        self,
        tournament: Tournament,
        match_id: int,
        winner_id: int,
        loser_id: Optional[int] = None,
        **kwargs,
    ) -> bool:
        """Record the result of a match and propagate participants through the bracket.

        Enforces:
        - Validation: match must be ready, not completed, and winner must be a participant.
        - Two-loss elimination: losers from WB drop to LB; losers in LB receive their 2nd loss.
        - Grand final reset logic: if LB champion wins GF, reset match is activated.
        """
        self._wire_destinations(tournament)
        match = tournament.find_match_by_id(match_id)
        if match is None:
            return False

        if match.status == MatchStatus.COMPLETED or match.status == MatchStatus.CANCELLED:
            return False

        # Participants must be present
        if match.participant1_id == -1 or match.participant2_id == -1:
            return False

        # Winner must be one of the participants
        if winner_id not in (match.participant1_id, match.participant2_id):
            return False

        # Determine loser
        actual_loser_id = (
            loser_id
            if loser_id is not None
            else match.get_opponent_of(winner_id)
        )

        match.winner_id = winner_id
        match.loser_id = actual_loser_id
        match.status = MatchStatus.COMPLETED
        if kwargs:
            match.score_data.update(kwargs)

        # Apply bracket progression
        self._propagate_match_outcome(tournament, match)

        return True

    # =========================================================================
    # STANDINGS CALCULATION
    # =========================================================================

    def update_standings(self, tournament: Tournament) -> None:
        """Recalculate standings for all participants in the Double Elimination tournament."""
        if not tournament.standings:
            tournament.standings = [Standing(p.id) for p in tournament.participants]

        # Reset counts
        standing_map: Dict[int, Standing] = {s.participant_id: s for s in tournament.standings}
        for s in standing_map.values():
            s.matches_played = 0
            s.wins = 0
            s.losses = 0
            s.points = 0.0

        for r in tournament.rounds:
            for m in r.matches:
                if m.status == MatchStatus.COMPLETED and not m.is_bye:
                    w_s = standing_map.get(m.winner_id)
                    l_s = standing_map.get(m.loser_id)
                    if w_s:
                        w_s.record_win(points=1.0, opponent_id=m.loser_id)
                    if l_s:
                        l_s.record_loss(opponent_id=m.winner_id)

    # =========================================================================
    # TOURNAMENT COMPLETION & NEXT MATCHES
    # =========================================================================

    def is_complete(self, tournament: Tournament) -> bool:
        """Check if the Double Elimination tournament has concluded."""
        gf_round = self._find_round_by_bracket_type(tournament, BracketType.GRAND_FINAL)
        if not gf_round or not gf_round.matches:
            return False

        gf_match = gf_round.matches[0]
        if gf_match.status != MatchStatus.COMPLETED:
            return False

        reset_round = self._find_round_by_bracket_type(tournament, BracketType.RESET_FINAL)
        if not reset_round or not reset_round.matches:
            # No reset round configured
            return True

        reset_match = reset_round.matches[0]
        if reset_match.status == MatchStatus.CANCELLED:
            # WB champion won Grand Final -> Reset cancelled -> Tournament complete
            return True

        return reset_match.status == MatchStatus.COMPLETED

    def get_next_matches(self, tournament: Tournament) -> List[Match]:
        """Return matches ready to be played (both participants present, not completed)."""
        ready_matches: List[Match] = []
        for r in tournament.rounds:
            for m in r.matches:
                if (
                    m.participant1_id != -1
                    and m.participant2_id != -1
                    and m.status not in (MatchStatus.COMPLETED, MatchStatus.CANCELLED)
                ):
                    ready_matches.append(m)
        return ready_matches

    def get_loss_counts(self, tournament: Tournament) -> Dict[int, int]:
        """Return a mapping of participant_id -> total non-bye losses suffered."""
        losses: Dict[int, int] = {p.id: 0 for p in tournament.participants}
        for r in tournament.rounds:
            for m in r.matches:
                if m.status == MatchStatus.COMPLETED and not m.is_bye:
                    if m.loser_id in losses:
                        losses[m.loser_id] += 1
        return losses

    def get_champion(self, tournament: Tournament) -> Optional[int]:
        """Return the participant ID of the tournament champion if finished."""
        if not self.is_complete(tournament):
            return None

        reset_round = self._find_round_by_bracket_type(tournament, BracketType.RESET_FINAL)
        if reset_round and reset_round.matches:
            reset_match = reset_round.matches[0]
            if reset_match.status == MatchStatus.COMPLETED:
                return reset_match.winner_id

        gf_round = self._find_round_by_bracket_type(tournament, BracketType.GRAND_FINAL)
        if gf_round and gf_round.matches:
            gf_match = gf_round.matches[0]
            if gf_match.status == MatchStatus.COMPLETED:
                return gf_match.winner_id

        return None

    # =========================================================================
    # INTERNAL PROPAGATION HELPERS
    # =========================================================================

    def _propagate_match_outcome(self, tournament: Tournament, completed_match: Match) -> None:
        """Propagate winner and loser forward to their destination matches."""
        winner_id = completed_match.winner_id
        loser_id = completed_match.loser_id

        # 1. Propagate Winner
        if completed_match.winner_destination_match_id != -1:
            dest_match = tournament.find_match_by_id(completed_match.winner_destination_match_id)
            if dest_match is not None:
                if dest_match.source_match1_id == completed_match.match_id:
                    dest_match.participant1_id = winner_id
                elif dest_match.source_match2_id == completed_match.match_id:
                    dest_match.participant2_id = winner_id
                elif dest_match.participant1_id == -1:
                    dest_match.participant1_id = winner_id
                else:
                    dest_match.participant2_id = winner_id

        # 2. Propagate Loser (if dropping to Losers' Bracket)
        if completed_match.loser_destination_match_id != -1 and loser_id != -1:
            dest_match = tournament.find_match_by_id(completed_match.loser_destination_match_id)
            if dest_match is not None:
                if completed_match.loser_destination_slot == 1:
                    dest_match.participant1_id = loser_id
                else:
                    dest_match.participant2_id = loser_id

        # 3. Handle Grand Final logic
        if completed_match.bracket_type == BracketType.GRAND_FINAL:
            wb_champ = completed_match.participant1_id  # WB Final winner is participant1
            lb_champ = completed_match.participant2_id  # LB Final winner is participant2

            reset_round = self._find_round_by_bracket_type(tournament, BracketType.RESET_FINAL)
            if reset_round and reset_round.matches:
                reset_match = reset_round.matches[0]
                if winner_id == wb_champ:
                    # WB winner won GF: WB has 0 losses, LB has 2 losses -> Tournament Over
                    reset_match.status = MatchStatus.CANCELLED
                else:
                    # LB winner won GF: WB suffered 1st loss, LB has 1 loss -> RESET FINAL REQUIRED
                    reset_match.participant1_id = wb_champ
                    reset_match.participant2_id = lb_champ
                    reset_match.status = MatchStatus.PENDING

        # 4. Check for newly created BYE situations in downstream matches
        self._cascade_byes(tournament.rounds)

    def _propagate_initial_byes(self, rounds: List[Round]) -> None:
        """Propagate initial Round 1 BYE winners into subsequent matches and mark LB byes."""
        wb_r1 = rounds[0]
        for match in wb_r1.matches:
            if match.status == MatchStatus.COMPLETED and match.is_bye:
                # Winner advances
                if match.winner_id != -1 and match.winner_destination_match_id != -1:
                    dest = self._find_match_in_rounds(rounds, match.winner_destination_match_id)
                    if dest is not None:
                        if dest.source_match1_id == match.match_id:
                            dest.participant1_id = match.winner_id
                        elif dest.source_match2_id == match.match_id:
                            dest.participant2_id = match.winner_id

        # In LB Round 1, if one slot's source was a BYE in WB1, that slot receives no participant
        # and the other slot (the real loser) receives an automatic BYE!
        self._cascade_byes(rounds)

    def _cascade_byes(self, rounds: List[Round]) -> None:
        """Recursively resolve BYE matches in LB rounds."""
        changed = True
        while changed:
            changed = False
            for r in rounds:
                if r.bracket_type == BracketType.LOSERS_BRACKET:
                    for m in r.matches:
                        if m.status == MatchStatus.PENDING:
                            empty1 = self._is_source_permanently_empty(rounds, m, slot=1)
                            empty2 = self._is_source_permanently_empty(rounds, m, slot=2)

                            has_p1 = m.participant1_id != -1
                            has_p2 = m.participant2_id != -1

                            # Case 1: Both slots will never arrive -> Double BYE match
                            if empty1 and empty2:
                                m.winner_id = -1
                                m.loser_id = -1
                                m.status = MatchStatus.COMPLETED
                                m.is_bye = True
                                self._advance_bye_winner(rounds, m)
                                changed = True
                            # Case 2: P1 is present and slot 2 will never arrive -> P1 wins by BYE
                            elif has_p1 and empty2:
                                m.winner_id = m.participant1_id
                                m.loser_id = -1
                                m.status = MatchStatus.COMPLETED
                                m.is_bye = True
                                self._advance_bye_winner(rounds, m)
                                changed = True
                            # Case 3: P2 is present and slot 1 will never arrive -> P2 wins by BYE
                            elif has_p2 and empty1:
                                m.winner_id = m.participant2_id
                                m.loser_id = -1
                                m.status = MatchStatus.COMPLETED
                                m.is_bye = True
                                self._advance_bye_winner(rounds, m)
                                changed = True

    def _is_source_permanently_empty(self, rounds: List[Round], match: Match, slot: int) -> bool:
        """Check whether slot 1 or 2 of a match will never receive a participant."""
        # Case A: Feeder via source_match1_id / source_match2_id (winner of a previous LB match)
        src_id = match.source_match1_id if slot == 1 else match.source_match2_id
        if src_id != -1:
            src = self._find_match_in_rounds(rounds, src_id)
            if src is not None and src.status == MatchStatus.COMPLETED and src.winner_id == -1:
                return True

        # Case B: Feeder via winner_destination_match_id
        for r in rounds:
            for src in r.matches:
                if src.winner_destination_match_id == match.match_id:
                    if (slot == 1 and src.match_id == match.source_match1_id) or (
                        slot == 2 and src.match_id == match.source_match2_id
                    ):
                        if src.status == MatchStatus.COMPLETED and src.winner_id == -1:
                            return True

                # Case C: Feeder via loser_destination_match_id (loser from WB)
                if src.loser_destination_match_id == match.match_id and src.loser_destination_slot == slot:
                    # If this WB match was a completed BYE match in WB, it produced no loser!
                    if src.status == MatchStatus.COMPLETED and src.is_bye:
                        return True
        return False

    def _advance_bye_winner(self, rounds: List[Round], match: Match) -> None:
        """Advance the winner of an automatic BYE match in LB."""
        if match.winner_destination_match_id != -1 and match.winner_id != -1:
            dest = self._find_match_in_rounds(rounds, match.winner_destination_match_id)
            if dest is not None:
                if dest.source_match1_id == match.match_id:
                    dest.participant1_id = match.winner_id
                elif dest.source_match2_id == match.match_id:
                    dest.participant2_id = match.winner_id
                elif dest.participant1_id == -1:
                    dest.participant1_id = match.winner_id
                else:
                    dest.participant2_id = match.winner_id

    @staticmethod
    def _find_round_by_bracket_type(tournament: Tournament, b_type: BracketType) -> Optional[Round]:
        for r in tournament.rounds:
            if r.bracket_type == b_type:
                return r
        return None

    @staticmethod
    def _find_match_in_rounds(rounds: List[Round], match_id: int) -> Optional[Match]:
        for r in rounds:
            for m in r.matches:
                if m.match_id == match_id:
                    return m
        return None
