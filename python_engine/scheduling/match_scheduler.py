"""Core match scheduling engine for tournament match-to-venue assignment."""

import json
from datetime import datetime, timedelta, time
from typing import Dict, List, Optional, Tuple, Any, Set

from python_engine.scheduling.venue import Venue
from python_engine.scheduling.time_slot import TimeSlot, ScheduledMatch
from python_engine.scheduling.scheduling_rules import SchedulingRules


# ---------------------------------------------------------------------------
# ScheduleResult
# ---------------------------------------------------------------------------

class ScheduleResult:
    """Outcome of a tournament scheduling run."""

    def __init__(
        self,
        scheduled_matches: List[ScheduledMatch],
        unscheduled_matches: list,
        deferred_matches: list,
        conflicts: List[str],
        total_duration_minutes: int,
        venue_utilization: Dict[int, float],
        start_time: Optional[datetime],
        end_time: Optional[datetime],
    ):
        self.scheduled_matches = list(scheduled_matches)
        self.unscheduled_matches = list(unscheduled_matches)
        self.deferred_matches = list(deferred_matches)
        self.conflicts = list(conflicts)
        self.total_duration_minutes = int(total_duration_minutes)
        self.venue_utilization = dict(venue_utilization)
        self.start_time = start_time
        self.end_time = end_time

    def to_dict(self) -> Dict[str, Any]:
        """Serialize schedule result to JSON-compatible dictionary."""
        return {
            "scheduledMatches": [m.to_dict() for m in self.scheduled_matches],
            "unscheduledMatches": [
                {
                    "matchId": getattr(m, "match_id", getattr(m, "id", -1)),
                    "roundId": getattr(m, "round_id", 0),
                    "participant1Id": getattr(m, "participant1_id", -1),
                    "participant2Id": getattr(m, "participant2_id", -1),
                    "reason": "dependency_unmet_or_no_slot",
                }
                for m in self.unscheduled_matches
            ],
            "deferredMatches": [
                {
                    "matchId": getattr(m, "match_id", getattr(m, "id", -1)),
                    "roundId": getattr(m, "round_id", 0),
                    "bracketType": str(getattr(m, "bracket_type", "")),
                    "reason": "conditional_or_unknown_participants",
                }
                for m in self.deferred_matches
            ],
            "conflicts": self.conflicts,
            "totalDurationMinutes": self.total_duration_minutes,
            "venueUtilization": {str(k): v for k, v in self.venue_utilization.items()},
            "startTime": self.start_time.isoformat() if self.start_time else None,
            "endTime": self.end_time.isoformat() if self.end_time else None,
        }

    def to_json(self, indent: int = 2) -> str:
        """Export result as formatted JSON string."""
        return json.dumps(self.to_dict(), indent=indent)

    @classmethod
    def from_dict(cls, data: Dict[str, Any]) -> "ScheduleResult":
        """Reconstruct ScheduleResult from dictionary."""
        scheduled = [
            ScheduledMatch.from_dict(sm) for sm in data.get("scheduledMatches", [])
        ]
        raw_util = data.get("venueUtilization", {})
        venue_util = {int(k): float(v) for k, v in raw_util.items()}

        raw_start = data.get("startTime")
        raw_end = data.get("endTime")

        return cls(
            scheduled_matches=scheduled,
            unscheduled_matches=data.get("unscheduledMatches", []),
            deferred_matches=data.get("deferredMatches", []),
            conflicts=data.get("conflicts", []),
            total_duration_minutes=data.get("totalDurationMinutes", 0),
            venue_utilization=venue_util,
            start_time=datetime.fromisoformat(raw_start) if raw_start else None,
            end_time=datetime.fromisoformat(raw_end) if raw_end else None,
        )

    def __repr__(self) -> str:
        return (
            f"<ScheduleResult scheduled={len(self.scheduled_matches)} "
            f"unscheduled={len(self.unscheduled_matches)} "
            f"deferred={len(self.deferred_matches)} "
            f"conflicts={len(self.conflicts)}>"
        )


# ---------------------------------------------------------------------------
# MatchScheduler
# ---------------------------------------------------------------------------

class MatchScheduler:
    """Assigns tournament matches to venues and discrete time slots.

    Design principles:
    - BYE matches never consume a physical venue or time slot.
    - Reset Final (conditional Grand Final) is always deferred.
    - Matches with unresolved dependencies or unknown participants are placed in unscheduled/deferred.
    - Swiss round N+1 matches wait until round N results are complete.
    - Sport configuration provides default durations; organizer rules override them.
    - Scheduling logic is fully decoupled from sport score validation.
    """

    COMPLETED_STATUSES = {"COMPLETED", "FINISHED", "DONE"}
    SKIP_STATUSES = {"CANCELLED", "WALKOVER"}

    def __init__(self):
        # Per-venue list of booked TimeSlots
        self._venue_slots: Dict[int, List[TimeSlot]] = {}
        # Per-participant list of booked intervals: (start_dt, end_dt)
        self._participant_intervals: Dict[int, List[Tuple[datetime, datetime]]] = {}
        # Per-participant latest match end time
        self._participant_last_end: Dict[int, datetime] = {}

    # ------------------------------------------------------------------
    # Public Entry Point
    # ------------------------------------------------------------------

    def schedule(
        self,
        tournament_or_matches,
        venues: List[Venue],
        rules: Optional[SchedulingRules] = None,
        sport=None,
    ) -> ScheduleResult:
        """Schedule tournament matches across available venues.

        Args:
            tournament_or_matches: Tournament instance, Round list, or Match list.
            venues: List of Venue resources.
            rules: SchedulingRules configuration. If None and sport provided,
                   seeded from sport defaults.
            sport: Optional BaseSport instance for duration/rest defaults.

        Returns:
            ScheduleResult with scheduled, unscheduled, deferred, and conflict details.
        """
        if rules is None:
            if sport is not None:
                rules = SchedulingRules.from_sport(sport, tournament_start=datetime.now())
            else:
                rules = SchedulingRules(tournament_start=datetime.now())
        elif sport is not None:
            # If rules duration wasn't explicitly changed from base default (45), adopt sport
            pass

        rules.validate()

        if not venues:
            return ScheduleResult(
                scheduled_matches=[],
                unscheduled_matches=[],
                deferred_matches=[],
                conflicts=["No venues provided. Cannot schedule any matches."],
                total_duration_minutes=0,
                venue_utilization={},
                start_time=None,
                end_time=None,
            )

        # Reset tracking state
        self._venue_slots = {v.venue_id: [] for v in venues}
        self._participant_intervals = {}
        self._participant_last_end = {}

        scheduled: List[ScheduledMatch] = []
        unscheduled = []
        deferred = []
        conflicts: List[str] = []

        all_matches = self._collect_all_matches(tournament_or_matches)
        match_by_id = {getattr(m, "match_id", getattr(m, "id", -1)): m for m in all_matches}
        completed_ids = self._get_completed_match_ids(all_matches)

        for match in all_matches:
            m_id = getattr(match, "match_id", getattr(match, "id", -1))
            is_bye = getattr(match, "is_bye", False)
            status = getattr(match, "status", "PENDING")
            status_str = status.value if hasattr(status, "value") else str(status)
            bracket_type = getattr(match, "bracket_type", "")
            bracket_str = bracket_type.value if hasattr(bracket_type, "value") else str(bracket_type)

            p1 = getattr(match, "participant1_id", -1)
            p2 = getattr(match, "participant2_id", -1)
            winner_id = getattr(match, "winner_id", -1)
            inferred_bye = (
                status_str.upper() in self.COMPLETED_STATUSES
                and winner_id not in (-1, None)
                and ((p1 in (-1, None)) != (p2 in (-1, None)))
            )

            # 1. Skip BYE matches entirely (do not consume venue/time slot)
            if is_bye or inferred_bye:
                continue

            # 2. Skip cancelled or walkover matches
            if status_str.upper() in self.SKIP_STATUSES:
                continue

            # 3. Double Elimination: Reset Final is always conditional/deferred
            if "RESET_FINAL" in bracket_str.upper():
                deferred.append(match)
                continue

            # 4. Dependency check on source matches
            src1 = getattr(match, "source_match1_id", -1)
            src2 = getattr(match, "source_match2_id", -1)
            dep_ok = self._dependency_met(src1, src2, match_by_id, completed_ids)

            if not dep_ok:
                unscheduled.append(match)
                continue

            # 5. Unknown participants check
            p1 = getattr(match, "participant1_id", -1)
            p2 = getattr(match, "participant2_id", -1)
            if p1 == -1 or p2 == -1:
                unscheduled.append(match)
                continue

            # 6. Attempt to schedule the match
            earliest_start = rules.tournament_start
            sm = self._schedule_match(match, venues, rules, earliest_start)

            if sm is not None:
                scheduled.append(sm)
                self._record_participant_interval(p1, sm.start_time, sm.end_time)
                self._record_participant_interval(p2, sm.start_time, sm.end_time)
            else:
                conflicts.append(
                    f"Match #{m_id} (Participant {p1} vs Participant {p2}): "
                    f"Could not find a valid time slot within venue operating hours, "
                    f"maintenance windows, or participant rest constraints."
                )
                unscheduled.append(match)

        # Calculate venue utilization
        utilization = self._calculate_utilization(venues, rules, scheduled)

        # Overall tournament window
        start_time = min((sm.start_time for sm in scheduled), default=None)
        end_time = max((sm.end_time for sm in scheduled), default=None)

        total_minutes = 0
        if start_time and end_time:
            total_minutes = int((end_time - start_time).total_seconds() // 60)

        return ScheduleResult(
            scheduled_matches=scheduled,
            unscheduled_matches=unscheduled,
            deferred_matches=deferred,
            conflicts=conflicts,
            total_duration_minutes=total_minutes,
            venue_utilization=utilization,
            start_time=start_time,
            end_time=end_time,
        )

    # ------------------------------------------------------------------
    # Match Collection & Dependencies
    # ------------------------------------------------------------------

    def _collect_all_matches(self, tournament_or_matches) -> list:
        """Extract a flat list of matches in stage, round, and fixture order."""
        if hasattr(tournament_or_matches, "rounds") or hasattr(tournament_or_matches, "groups"):
            matches = []
            for grp in getattr(tournament_or_matches, "groups", []) or []:
                for rnd in getattr(grp, "rounds", []) or []:
                    matches.extend(getattr(rnd, "matches", []))
            for rnd in getattr(tournament_or_matches, "rounds", []) or []:
                matches.extend(getattr(rnd, "matches", []))
            return matches
        elif hasattr(tournament_or_matches, "matches"):
            return list(tournament_or_matches.matches)
        elif isinstance(tournament_or_matches, (list, tuple)):
            # Check if it's a list of rounds
            if tournament_or_matches and hasattr(tournament_or_matches[0], "matches"):
                matches = []
                for rnd in tournament_or_matches:
                    matches.extend(getattr(rnd, "matches", []))
                return matches
            return list(tournament_or_matches)
        return []

    def _get_completed_match_ids(self, all_matches) -> Set[int]:
        """Return the set of IDs for matches that are finished."""
        completed = set()
        for m in all_matches:
            status = getattr(m, "status", "PENDING")
            status_str = status.value if hasattr(status, "value") else str(status)
            if status_str.upper() in self.COMPLETED_STATUSES:
                m_id = getattr(m, "match_id", getattr(m, "id", -1))
                completed.add(m_id)
        return completed

    def _dependency_met(
        self,
        src1_id: int,
        src2_id: int,
        match_by_id: Dict[int, Any],
        completed_ids: Set[int],
    ) -> bool:
        """Verify that any non-negative source match dependencies are fully completed."""
        if src1_id not in (-1, None):
            if src1_id not in completed_ids:
                return False
        if src2_id not in (-1, None):
            if src2_id not in completed_ids:
                return False
        return True

    # ------------------------------------------------------------------
    # Scheduling Strategy Dispatcher
    # ------------------------------------------------------------------

    def _schedule_match(
        self,
        match,
        venues: List[Venue],
        rules: SchedulingRules,
        earliest_start: datetime,
    ) -> Optional[ScheduledMatch]:
        """Find and commit the best venue and time slot for match based on rules."""
        strategy = rules.scheduling_strategy
        duration = timedelta(minutes=rules.match_duration_minutes)

        if strategy == "SEQUENTIAL":
            # Primary venue is used; matches run sequentially
            venue = venues[0]
            start = self._find_next_slot(match, venue, earliest_start, rules)
            if start is None:
                return None
            end = start + duration
            sm = self._make_scheduled_match(match, venue, start, end, rules.match_duration_minutes)
            self._venue_slots[venue.venue_id].append(sm.slot)
            return sm

        elif strategy in ("PARALLEL", "EARLIEST_AVAILABLE"):
            best_venue: Optional[Venue] = None
            best_start: Optional[datetime] = None

            for venue in venues:
                start = self._find_next_slot(match, venue, earliest_start, rules)
                if start is None:
                    continue

                if best_start is None or start < best_start:
                    best_start = start
                    best_venue = venue
                elif start == best_start:
                    # Tie-breaker: distribute load by picking venue with fewer booked minutes
                    load_curr = sum(
                        s.duration_minutes
                        for s in self._venue_slots.get(venue.venue_id, [])
                    )
                    load_best = sum(
                        s.duration_minutes
                        for s in self._venue_slots.get(best_venue.venue_id, [])
                    )
                    if load_curr < load_best or (
                        load_curr == load_best and venue.venue_id < best_venue.venue_id
                    ):
                        best_start = start
                        best_venue = venue

            if best_venue is None or best_start is None:
                return None

            end = best_start + duration
            sm = self._make_scheduled_match(
                match, best_venue, best_start, end, rules.match_duration_minutes
            )
            self._venue_slots[best_venue.venue_id].append(sm.slot)
            return sm

        return None

    # ------------------------------------------------------------------
    # Slot Finder (Constraint Satisfier)
    # ------------------------------------------------------------------

    def _find_next_slot(
        self,
        match,
        venue: Venue,
        after_dt: datetime,
        rules: SchedulingRules,
    ) -> Optional[datetime]:
        """Search for the earliest valid start time for match on venue after after_dt."""
        p1 = getattr(match, "participant1_id", -1)
        p2 = getattr(match, "participant2_id", -1)

        duration = timedelta(minutes=rules.match_duration_minutes)

        # Baseline start is max of requested earliest, tournament start, and participant rest
        candidate = max(
            after_dt,
            rules.tournament_start,
            self._participant_earliest_start(p1, rules),
            self._participant_earliest_start(p2, rules),
        )

        max_days = rules.max_days if rules.allow_multi_day else 1

        for _ in range(max_days):
            current_date = candidate.date()

            # Align candidate with venue's daily operating window
            day_open = datetime.combine(current_date, venue.daily_start_time)
            if current_date == rules.tournament_start.date() and day_open < rules.tournament_start:
                day_open = rules.tournament_start

            if candidate < day_open:
                candidate = day_open

            day_close = datetime.combine(current_date, venue.daily_end_time)

            step_count = 0
            while candidate + duration <= day_close and step_count < 250:
                step_count += 1
                cand_end = candidate + duration

                # Check tournament deadline
                if rules.tournament_end and cand_end > rules.tournament_end:
                    return None

                # 1. Venue Maintenance Window Check
                maint_ok, next_maint = self._venue_maintenance_ok(venue, candidate, cand_end)
                if not maint_ok:
                    candidate = next_maint
                    continue

                # 2. Venue Booking / Changeover Conflict Check
                venue_ok, next_venue = self._venue_booking_ok(
                    venue.venue_id, candidate, cand_end, rules
                )
                if not venue_ok:
                    candidate = next_venue
                    continue

                # 3. Participant 1 Rest Check
                p1_ok, next_p1 = self._participant_rest_ok(p1, candidate, cand_end, rules)
                if not p1_ok:
                    candidate = next_p1
                    if candidate.time() < venue.daily_start_time:
                        candidate = datetime.combine(candidate.date(), venue.daily_start_time)
                    continue

                # 4. Participant 2 Rest Check
                p2_ok, next_p2 = self._participant_rest_ok(p2, candidate, cand_end, rules)
                if not p2_ok:
                    candidate = next_p2
                    if candidate.time() < venue.daily_start_time:
                        candidate = datetime.combine(candidate.date(), venue.daily_start_time)
                    continue

                # 5. Participant Availability Windows Check (if provided)
                avail_ok, next_avail = self._participant_availability_ok(
                    p1, candidate, cand_end, rules
                )
                if not avail_ok:
                    if next_avail is None:
                        return None
                    candidate = next_avail
                    continue

                avail_ok, next_avail = self._participant_availability_ok(
                    p2, candidate, cand_end, rules
                )
                if not avail_ok:
                    if next_avail is None:
                        return None
                    candidate = next_avail
                    continue

                # All constraints satisfied: candidate is a valid start time!
                return candidate

            # Slot could not be accommodated on current_date
            if not rules.allow_multi_day:
                break

            # Advance candidate to the opening of the next calendar day
            next_date = current_date + timedelta(days=1)
            candidate = datetime.combine(next_date, venue.daily_start_time)
            candidate = max(
                candidate,
                self._participant_earliest_start(p1, rules),
                self._participant_earliest_start(p2, rules),
            )
            if candidate.time() < venue.daily_start_time:
                candidate = datetime.combine(candidate.date(), venue.daily_start_time)

            if rules.tournament_end and candidate >= rules.tournament_end:
                break

        return None

    # ------------------------------------------------------------------
    # Constraint Helpers
    # ------------------------------------------------------------------

    def _venue_maintenance_ok(
        self, venue: Venue, cand_start: datetime, cand_end: datetime
    ) -> Tuple[bool, datetime]:
        """Check if [cand_start, cand_end] overlaps venue maintenance."""
        for m_start, m_end in venue.maintenance_windows:
            if cand_start < m_end and cand_end > m_start:
                return False, m_end
        return True, cand_start

    def _venue_booking_ok(
        self, venue_id: int, cand_start: datetime, cand_end: datetime, rules: SchedulingRules
    ) -> Tuple[bool, datetime]:
        """Check if venue has conflicts with existing bookings (including changeover buffer)."""
        changeover = timedelta(minutes=rules.changeover_minutes)
        for slot in self._venue_slots.get(venue_id, []):
            slot_start_buffer = slot.start_time - changeover
            slot_end_buffer = slot.end_time + changeover
            if cand_start < slot_end_buffer and cand_end > slot_start_buffer:
                return False, slot_end_buffer
        return True, cand_start

    def _participant_rest_ok(
        self,
        participant_id: int,
        cand_start: datetime,
        cand_end: datetime,
        rules: SchedulingRules,
    ) -> Tuple[bool, datetime]:
        """Check if participant receives sufficient rest around existing bookings."""
        if participant_id in (-1, None):
            return True, cand_start

        rest = timedelta(minutes=rules.min_rest_minutes)
        intervals = self._participant_intervals.get(participant_id, [])

        for p_start, p_end in intervals:
            forbidden_start = p_start - rest
            forbidden_end = p_end + rest
            if cand_start < forbidden_end and cand_end > forbidden_start:
                return False, forbidden_end

        return True, cand_start

    def _participant_availability_ok(
        self,
        participant_id: int,
        cand_start: datetime,
        cand_end: datetime,
        rules: SchedulingRules,
    ) -> Tuple[bool, Optional[datetime]]:
        """Check if [cand_start, cand_end] falls within organizer-supplied participant windows."""
        if participant_id in (-1, None) or rules.participant_availability is None:
            return True, cand_start

        windows = rules.participant_availability.get(participant_id)
        if not windows:
            return True, cand_start

        for w_start, w_end in windows:
            if w_start <= cand_start and cand_end <= w_end:
                return True, cand_start

        duration = cand_end - cand_start
        future_starts = [
            w_start
            for w_start, w_end in windows
            if w_start > cand_start and (w_end - w_start) >= duration
        ]
        if future_starts:
            return False, min(future_starts)

        return False, None

    def _participant_earliest_start(self, participant_id: int, rules: SchedulingRules) -> datetime:
        """Earliest datetime a participant can start their next match."""
        if participant_id in (-1, None) or participant_id not in self._participant_last_end:
            return rules.tournament_start
        last_end = self._participant_last_end[participant_id]
        return last_end + timedelta(minutes=rules.min_rest_minutes)

    def _record_participant_interval(
        self, participant_id: int, start: datetime, end: datetime
    ) -> None:
        """Record a scheduled match interval for participant."""
        if participant_id in (-1, None):
            return
        if participant_id not in self._participant_intervals:
            self._participant_intervals[participant_id] = []
        self._participant_intervals[participant_id].append((start, end))

        existing = self._participant_last_end.get(participant_id)
        if existing is None or end > existing:
            self._participant_last_end[participant_id] = end

    # ------------------------------------------------------------------
    # ScheduledMatch Builder
    # ------------------------------------------------------------------

    def _make_scheduled_match(
        self,
        match,
        venue: Venue,
        start: datetime,
        end: datetime,
        duration_minutes: int,
    ) -> ScheduledMatch:
        round_id = getattr(match, "round_id", getattr(match, "round_number", 0))
        match_id = getattr(match, "match_id", getattr(match, "id", 0))
        p1 = getattr(match, "participant1_id", -1)
        p2 = getattr(match, "participant2_id", -1)

        return ScheduledMatch(
            match_id=int(match_id),
            round_id=int(round_id) if round_id is not None else 0,
            venue_id=venue.venue_id,
            venue_name=venue.name,
            start_time=start,
            end_time=end,
            duration_minutes=int(duration_minutes),
            participant1_id=int(p1),
            participant2_id=int(p2),
            status="SCHEDULED",
        )

    # ------------------------------------------------------------------
    # Venue Utilization
    # ------------------------------------------------------------------

    def _calculate_utilization(
        self,
        venues: List[Venue],
        rules: SchedulingRules,
        scheduled: List[ScheduledMatch],
    ) -> Dict[int, float]:
        """Compute the utilization percentage for each venue."""
        utilization: Dict[int, float] = {}

        if not scheduled:
            return {v.venue_id: 0.0 for v in venues}

        first_day = min(sm.start_time.date() for sm in scheduled)
        last_day = max(sm.end_time.date() for sm in scheduled)
        days = (last_day - first_day).days + 1

        for venue in venues:
            daily_mins = (
                datetime.combine(first_day, venue.daily_end_time)
                - datetime.combine(first_day, venue.daily_start_time)
            ).total_seconds() / 60.0

            total_capacity = daily_mins * days
            booked = sum(
                sm.duration_minutes
                for sm in scheduled
                if sm.venue_id == venue.venue_id
            )
            if total_capacity > 0:
                util_pct = round((booked / total_capacity) * 100.0, 2)
            else:
                util_pct = 0.0
            utilization[venue.venue_id] = util_pct

        return utilization
