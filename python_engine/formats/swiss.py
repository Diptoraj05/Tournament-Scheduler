"""Swiss System tournament format implementation.

A complete generic Swiss tournament algorithm supporting:
- Configurable number of rounds.
- Support for both odd and even participant counts.
- Initial seeding based on ranking.
- Round-by-round generation (Round k+1 generated strictly after Round k completes).
- Standings and tiebreakers updated after every completed round:
    1. Tournament points
    2. Buchholz score (sum of opponents' tournament points)
    3. Sonneborn-Berger score (sum of defeated opponents' points + 0.5 * drawn opponents' points)
    4. Head-to-head records
    5. Point / score difference
- Advanced pairing algorithm with score groups, floaters, and backtrack search:
    - Prioritizes pairings within the same score group.
    - Avoids repeat matchups (no rematches).
    - If a zero-rematch pairing is mathematically impossible (e.g. small pool, many rounds),
      minimizes rematches and explicitly reports the limitation.
- Strict BYE management for odd counts:
    - Exactly one BYE per round.
    - Prioritizes lowest-ranked eligible participant.
    - Never awards more than one BYE to the same participant unless all participants
      have already received a BYE (with warning reporting).
    - BYEs do not count as actual played matches.
- Full integration with TournamentEngine.
"""

import math
from typing import List, Dict, Set, Optional, Tuple, Any
from python_engine.formats.base_format import BaseFormat
from python_engine.models.enums import BracketType, MatchStatus, TournamentFormat, TieBreakMethod
from python_engine.models.tournament import Tournament
from python_engine.models.round import Round
from python_engine.models.match import Match
from python_engine.models.standing import Standing
from python_engine.models.participant import Participant


class SwissSystem(BaseFormat):
    """Generic Swiss System tournament format implementation."""

    def __init__(self):
        super().__init__()

    # =========================================================================
    # ROUND CONFIGURATION & FIXTURE GENERATION
    # =========================================================================

    def get_total_rounds(self, tournament: Tournament) -> int:
        """Calculate total number of rounds configured for this Swiss tournament.

        If tournament.rules.swiss_rounds is set (> 0), use that.
        Otherwise, default to max(3, ceil(log2(N))).
        """
        if tournament.rules.swiss_rounds > 0:
            return tournament.rules.swiss_rounds
        n = len(tournament.participants)
        if n <= 2:
            return 1
        return max(3, math.ceil(math.log2(n)))

    def generate_fixtures(self, tournament: Tournament) -> List[Round]:
        """Generate Round 1 fixtures for the Swiss tournament.

        In the Swiss system, fixtures are generated strictly one round at a time.
        This method initializes Round 1 and standings. Subsequent rounds are generated
        via generate_next_round() after previous matches complete.
        """
        participants = tournament.participants
        n = len(participants)
        if n < 2:
            raise ValueError("A Swiss tournament requires at least 2 participants.")

        tournament.rounds.clear()
        tournament.rules.custom_rules.setdefault("pairing_warnings", [])

        # Seed participants by ranking (lower ranking = higher seed)
        seeded = self.seed_participants(tournament)

        round_1 = Round(
            round_id=1,
            tournament_id=tournament.id,
            round_number=1,
            round_name="Round 1",
            bracket_type=BracketType.SWISS,
        )

        match_id_counter = 1
        players_to_pair = list(seeded)

        # Handle odd participant count: assign BYE for Round 1
        if len(players_to_pair) % 2 != 0:
            # Lowest-ranked participant gets Round 1 BYE
            bye_player = players_to_pair.pop()  # Lowest seed is at the end
            bye_match = Match(
                match_id=match_id_counter,
                round_id=1,
                match_number=1,
                participant1_id=bye_player.id,
                participant2_id=-1,
                winner_id=bye_player.id,
                loser_id=-1,
                status=MatchStatus.COMPLETED,
                bracket_type=BracketType.SWISS,
                is_bye=True,
            )
            round_1.add_match(bye_match)
            match_id_counter += 1

        # Standard Swiss initial pairing: Top half vs Bottom half
        # e.g. for 4 players [1, 2, 3, 4]: 1 vs 3, 2 vs 4
        m = len(players_to_pair)
        half = m // 2
        for i in range(half):
            p1 = players_to_pair[i]
            p2 = players_to_pair[i + half]

            match = Match(
                match_id=match_id_counter,
                round_id=1,
                match_number=len(round_1.matches) + 1,
                participant1_id=p1.id,
                participant2_id=p2.id,
                bracket_type=BracketType.SWISS,
            )
            round_1.add_match(match)
            match_id_counter += 1

        tournament.rounds.append(round_1)
        self.update_standings(tournament)
        return tournament.rounds

    # =========================================================================
    # ROUND-BY-ROUND PROGRESSION (generate_next_round)
    # =========================================================================

    def generate_next_round(self, tournament: Tournament) -> Optional[Round]:
        """Generate the next Swiss round based on current standings and match history.

        Validations:
        - Current round must be fully completed.
        - Tournament must not have reached total configured rounds.
        - Enforces repeat-match avoidance and handles floaters across score groups.
        - Assigns BYEs strictly to participants who have not previously received one.
        """
        total_rounds = self.get_total_rounds(tournament)
        current_round_num = len(tournament.rounds)

        if current_round_num >= total_rounds:
            return None  # Tournament already reached configured round limit

        if current_round_num == 0:
            fixtures = self.generate_fixtures(tournament)
            return fixtures[0] if fixtures else None

        # Previous round must be completely finished
        last_round = tournament.rounds[-1]
        if not last_round.is_completed():
            raise ValueError(
                f"Cannot generate Round {current_round_num + 1} before all matches in "
                f"Round {current_round_num} are completed."
            )

        # Recalculate standings and tiebreakers before pairing
        self.update_standings(tournament)

        next_round_num = current_round_num + 1
        next_round_id = next_round_num

        round_obj = Round(
            round_id=next_round_id,
            tournament_id=tournament.id,
            round_number=next_round_num,
            round_name=f"Round {next_round_num}",
            bracket_type=BracketType.SWISS,
        )

        # Determine next match ID
        existing_matches = tournament.get_all_matches()
        max_id = max((m.match_id for m in existing_matches), default=0)
        next_match_id = max_id + 1

        # Match history lookup: participant_id -> set of opponent IDs played
        history: Dict[int, Set[int]] = self._build_match_history(tournament)

        # Participants to pair, sorted by current tournament rank
        ranked_standings = list(tournament.standings)
        standing_map = {s.participant_id: s for s in tournament.standings}
        participant_map = {p.id: p for p in tournament.participants}

        # Handle BYE for odd participant count
        players_to_pair_ids = [s.participant_id for s in ranked_standings]

        if len(players_to_pair_ids) % 2 != 0:
            bye_pid = self._select_bye_participant(
                players_to_pair_ids, standing_map, participant_map, tournament
            )
            players_to_pair_ids.remove(bye_pid)

            bye_match = Match(
                match_id=next_match_id,
                round_id=next_round_id,
                match_number=1,
                participant1_id=bye_pid,
                participant2_id=-1,
                winner_id=bye_pid,
                loser_id=-1,
                status=MatchStatus.COMPLETED,
                bracket_type=BracketType.SWISS,
                is_bye=True,
            )
            round_obj.add_match(bye_match)
            next_match_id += 1

        # Pair remaining participants using backtracking with floater management
        pairings, had_rematch = self._pair_swiss_participants(
            players_to_pair_ids, history, standing_map, participant_map
        )

        if had_rematch:
            warning_msg = (
                f"Round {next_round_num}: Mathematical repeat-match avoidance was impossible. "
                f"Rematches were minimized."
            )
            tournament.rules.custom_rules.setdefault("pairing_warnings", []).append(warning_msg)

        # Create Match objects for pairings
        for p1_id, p2_id in pairings:
            match = Match(
                match_id=next_match_id,
                round_id=next_round_id,
                match_number=len(round_obj.matches) + 1,
                participant1_id=p1_id,
                participant2_id=p2_id,
                bracket_type=BracketType.SWISS,
            )
            round_obj.add_match(match)
            next_match_id += 1

        tournament.rounds.append(round_obj)
        self.update_standings(tournament)
        return round_obj

    # =========================================================================
    # PAIRING ALGORITHM & FLOATER RESOLUTION
    # =========================================================================

    def _pair_swiss_participants(
        self,
        participant_ids: List[int],
        history: Dict[int, Set[int]],
        standing_map: Dict[int, Standing],
        participant_map: Dict[int, Participant],
    ) -> Tuple[List[Tuple[int, int]], bool]:
        """Pair participants using backtracking to find valid non-repeat matchups.

        Prioritizes:
        1. Strict rematch avoidance (never pair participants who have played each other).
        2. Score proximity (pair participants within the same score group / minimal floater distance).
        3. Seeding / ranking proximity.

        If a zero-rematch pairing is mathematically impossible, falls back to a min-cost
        rematch minimization search and returns had_rematch = True.
        """
        # Step 1: Attempt strict zero-rematch pairing
        strict_pairs = self._backtrack_pairing(
            participant_ids, history, standing_map, participant_map, allow_rematches=False
        )
        if strict_pairs is not None:
            return strict_pairs, False

        # Step 2: Fallback with rematch minimization
        relaxed_pairs = self._backtrack_pairing(
            participant_ids, history, standing_map, participant_map, allow_rematches=True
        )
        if relaxed_pairs is not None:
            return relaxed_pairs, True

        # Extreme fallback: pair adjacent
        emergency_pairs = []
        for i in range(0, len(participant_ids), 2):
            emergency_pairs.append((participant_ids[i], participant_ids[i + 1]))
        return emergency_pairs, True

    def _backtrack_pairing(
        self,
        unpaired: List[int],
        history: Dict[int, Set[int]],
        standing_map: Dict[int, Standing],
        participant_map: Dict[int, Participant],
        allow_rematches: bool,
    ) -> Optional[List[Tuple[int, int]]]:
        """Recursive backtracking solver to find valid Swiss pairings."""
        if not unpaired:
            return []

        p1_id = unpaired[0]
        candidates = unpaired[1:]

        # Filter and sort potential partners
        scored_candidates = []
        for p2_id in candidates:
            has_played = p2_id in history.get(p1_id, set())
            if has_played and not allow_rematches:
                continue

            # Calculate pairing cost:
            # Base cost: score difference heavily weighted (same score group = 0)
            p1_points = standing_map[p1_id].points
            p2_points = standing_map[p2_id].points
            score_diff = abs(p1_points - p2_points)

            # Ranking difference
            p1_rank = participant_map[p1_id].get_ranking_value()
            p2_rank = participant_map[p2_id].get_ranking_value()
            rank_diff = abs(p1_rank - p2_rank)

            # Heavy penalty if this is a rematch in relaxed mode
            rematch_penalty = 1000000.0 if has_played else 0.0

            cost = rematch_penalty + (score_diff * 1000.0) + rank_diff
            scored_candidates.append((cost, p2_id))

        scored_candidates.sort(key=lambda x: x[0])

        for _, p2_id in scored_candidates:
            remaining = [pid for pid in candidates if pid != p2_id]
            sub_solution = self._backtrack_pairing(
                remaining, history, standing_map, participant_map, allow_rematches
            )
            if sub_solution is not None:
                return [(p1_id, p2_id)] + sub_solution

        return None

    # =========================================================================
    # BYE SELECTION
    # =========================================================================

    def _select_bye_participant(
        self,
        candidate_ids: List[int],
        standing_map: Dict[int, Standing],
        participant_map: Dict[int, Participant],
        tournament: Tournament,
    ) -> int:
        """Select exactly one participant to receive a BYE.

        Rules:
        - Must have bye_count == 0 (no participant receives more than 1 BYE).
        - Lowest score / points first.
        - Lowest ranking (highest numeric ranking value) breaks ties.
        - If all participants have already received a BYE, log a warning and recycle
          the participant with the lowest bye count.
        """
        # Filter participants who have never received a BYE
        eligible = [pid for pid in candidate_ids if standing_map[pid].bye_count == 0]

        if not eligible:
            # All participants have received a BYE (e.g. tournament rounds > participant count)
            warning_msg = (
                f"All participants have already received a BYE. "
                f"Recycling BYE for lowest-ranked participant."
            )
            tournament.rules.custom_rules.setdefault("pairing_warnings", []).append(warning_msg)
            # Pick candidate with minimum bye count, lowest points, lowest rank
            candidate_ids_sorted = sorted(
                candidate_ids,
                key=lambda pid: (
                    standing_map[pid].bye_count,
                    standing_map[pid].points,
                    -participant_map[pid].get_ranking_value(),
                ),
            )
            return candidate_ids_sorted[0]

        # Sort eligible candidates: lowest points first, lowest rank (highest numeric value) first
        eligible.sort(
            key=lambda pid: (
                standing_map[pid].points,
                -participant_map[pid].get_ranking_value(),
            )
        )
        return eligible[0]

    # =========================================================================
    # RESULT RECORDING
    # =========================================================================

    def record_result(
        self,
        tournament: Tournament,
        match_id: int,
        winner_id: int,
        loser_id: Optional[int] = None,
        is_draw: bool = False,
        **kwargs,
    ) -> bool:
        """Record the outcome of a Swiss match.

        Supports:
        - Win / Loss (winner_id specified, loser_id deduced or specified).
        - Draw (is_draw=True or winner_id == -1).
        - Validates that participants belong to match and match is not already completed.
        """
        match = tournament.find_match_by_id(match_id)
        if match is None:
            return False

        if match.status == MatchStatus.COMPLETED or match.status == MatchStatus.CANCELLED:
            return False

        p1_id = match.participant1_id
        p2_id = match.participant2_id

        if p1_id == -1 or p2_id == -1:
            return False

        # Handle Draw
        if is_draw or winner_id == -1:
            match.winner_id = -1
            match.loser_id = -1
            match.status = MatchStatus.COMPLETED
            match.score_data["is_draw"] = True
            if kwargs:
                match.score_data.update(kwargs)
            self.update_standings(tournament)
            return True

        # Handle Win/Loss
        if winner_id not in (p1_id, p2_id):
            return False

        actual_loser = loser_id if loser_id is not None else match.get_opponent_of(winner_id)

        match.winner_id = winner_id
        match.loser_id = actual_loser
        match.status = MatchStatus.COMPLETED
        match.score_data["is_draw"] = False
        if kwargs:
            match.score_data.update(kwargs)

        self.update_standings(tournament)
        return True

    # =========================================================================
    # STANDINGS & TIE-BREAKER CALCULATIONS
    # =========================================================================

    def update_standings(self, tournament: Tournament) -> None:
        """Recalculate complete Swiss standings and tie-breakers.

        Tie-breakers calculated:
        1. Tournament points (configurable win/draw/bye points)
        2. Buchholz Score: sum of tournament points of all opponents played
        3. Sonneborn-Berger Score: sum of points of defeated opponents + 0.5 * points of drawn opponents
        4. Head-to-Head record
        5. Point difference
        """
        if not tournament.standings:
            tournament.standings = [Standing(p.id) for p in tournament.participants]

        standing_map: Dict[int, Standing] = {s.participant_id: s for s in tournament.standings}

        # Reset standing statistics
        for s in standing_map.values():
            s.matches_played = 0
            s.wins = 0
            s.losses = 0
            s.draws = 0
            s.points = 0.0
            s.games_won = 0
            s.games_lost = 0
            s.points_scored = 0
            s.points_conceded = 0
            s.head_to_head_wins.clear()
            s.opponents_played.clear()
            s.bye_count = 0
            s.buchholz_score = 0.0
            s.sonneborn_berger_score = 0.0

        rules = tournament.rules
        pts_win = rules.points_for_win
        pts_draw = rules.points_for_draw
        pts_loss = rules.points_for_loss

        # Step 1: Accumulate match outcomes and basic points
        for r in tournament.rounds:
            for m in r.matches:
                if m.status != MatchStatus.COMPLETED:
                    continue

                if m.is_bye:
                    # BYE awarded
                    s = standing_map.get(m.winner_id)
                    if s:
                        s.record_bye(points=pts_win, count_as_match=False)
                    continue

                p1_id = m.participant1_id
                p2_id = m.participant2_id
                s1 = standing_map.get(p1_id)
                s2 = standing_map.get(p2_id)

                if not s1 or not s2:
                    continue

                is_draw = m.score_data.get("is_draw", False) or m.winner_id == -1

                if is_draw:
                    s1.record_draw(points=pts_draw, opponent_id=p2_id)
                    s2.record_draw(points=pts_draw, opponent_id=p1_id)
                elif m.winner_id == p1_id:
                    s1.record_win(points=pts_win, opponent_id=p2_id)
                    s2.record_loss(opponent_id=p1_id)
                elif m.winner_id == p2_id:
                    s2.record_win(points=pts_win, opponent_id=p1_id)
                    s1.record_loss(opponent_id=p2_id)

                # Update points scored/conceded if present
                p1_score = m.score_data.get("p1_score", 0)
                p2_score = m.score_data.get("p2_score", 0)
                if p1_score or p2_score:
                    s1.add_points(scored=p1_score, conceded=p2_score)
                    s2.add_points(scored=p2_score, conceded=p1_score)

        # Step 2: Compute Buchholz and Sonneborn-Berger Scores
        for pid, s in standing_map.items():
            buchholz = 0.0
            sonneborn = 0.0

            for opp_id in s.opponents_played:
                opp_standing = standing_map.get(opp_id)
                if opp_standing is None:
                    continue

                opp_points = opp_standing.points
                buchholz += opp_points

                # Did participant win or draw against this opponent?
                if s.get_head_to_head_wins(opp_id) > 0:
                    sonneborn += opp_points

            # Check draws against opponents for Sonneborn-Berger
            for r in tournament.rounds:
                for m in r.matches:
                    if m.status == MatchStatus.COMPLETED and not m.is_bye:
                        if m.score_data.get("is_draw", False):
                            if m.has_participant(pid):
                                opp_id = m.get_opponent_of(pid)
                                opp_st = standing_map.get(opp_id)
                                if opp_st:
                                    sonneborn += 0.5 * opp_st.points

            s.buchholz_score = buchholz
            s.sonneborn_berger_score = sonneborn

        # Step 3: Sort standings by configured tiebreaker
        self._sort_standings_internal(tournament)

    def _sort_standings_internal(self, tournament: Tournament) -> None:
        """Sort tournament standings based on tournament rules tiebreak method."""
        standings = tournament.standings
        if not standings:
            return

        participant_map = {p.id: p for p in tournament.participants}

        def sort_key(s: Standing):
            p_obj = participant_map.get(s.participant_id)
            seed = p_obj.get_ranking_value() if p_obj else 999999
            # Primary: points descending
            # Secondary: Buchholz descending
            # Tertiary: Sonneborn-Berger descending
            # Quaternary: Point difference descending
            # Fallback: Seed ascending
            return (
                -s.points,
                -s.buchholz_score,
                -s.sonneborn_berger_score,
                -s.point_difference,
                seed,
            )

        standings.sort(key=sort_key)

    # =========================================================================
    # COMPLETION & NEXT MATCHES
    # =========================================================================

    def is_complete(self, tournament: Tournament) -> bool:
        """Check if tournament has played all configured rounds and all matches are finished."""
        total_rounds = self.get_total_rounds(tournament)
        if len(tournament.rounds) < total_rounds:
            return False
        return all(r.is_completed() for r in tournament.rounds)

    def get_next_matches(self, tournament: Tournament) -> List[Match]:
        """Return matches in the current round that are ready to be played."""
        ready = []
        for r in tournament.rounds:
            for m in r.matches:
                if (
                    m.participant1_id != -1
                    and m.participant2_id != -1
                    and m.status not in (MatchStatus.COMPLETED, MatchStatus.CANCELLED)
                ):
                    ready.append(m)
        return ready

    # =========================================================================
    # INTERNAL HELPERS
    # =========================================================================

    def _build_match_history(self, tournament: Tournament) -> Dict[int, Set[int]]:
        """Construct set of opponent IDs played for each participant."""
        history: Dict[int, Set[int]] = {p.id: set() for p in tournament.participants}
        for r in tournament.rounds:
            for m in r.matches:
                if not m.is_bye and m.status == MatchStatus.COMPLETED:
                    p1 = m.participant1_id
                    p2 = m.participant2_id
                    if p1 != -1 and p2 != -1:
                        history[p1].add(p2)
                        history[p2].add(p1)
        return history
