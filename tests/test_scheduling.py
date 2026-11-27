"""Phase 6: Comprehensive unit tests for the Match Scheduling Module.

Covers:
1.  Single-venue sequential scheduling (no overlaps, sequential order)
2.  Multi-venue parallel scheduling (simultaneous matches on different courts)
3.  Participant overlap prevention (same participant cannot play two matches at once)
4.  Minimum rest period enforcement (participant receives required rest between matches)
5.  Venue operating hours respected (matches do not exceed daily close)
6.  Venue maintenance window avoided (matches do not overlap maintenance)
7.  BYE matches skipped (do not consume venues or time slots)
8.  Unresolved dependency deferred (matches waiting for source match results)
9.  Reset Final always deferred (conditional Grand Final in Double Elimination)
10. Swiss round dependencies (Round N+1 deferred until Round N completes)
11. Sport duration override (Badminton 45m vs Football 90m slot durations)
12. Impossible schedule reports conflict with descriptive explanation
13. ScheduleResult JSON serialization round-trip
14. Venue utilization calculation
15. Changeover time respected between consecutive matches at same venue
16. Multi-day tournament scheduling across calendar days
17. Participant availability window filtering
18. Integration: TournamentEngine Double Elimination fixture scheduling
19. Integration: TournamentEngine Swiss System incremental round scheduling
"""

import unittest
from datetime import datetime, date, time, timedelta
import json

from python_engine.scheduling.venue import Venue
from python_engine.scheduling.time_slot import TimeSlot, ScheduledMatch
from python_engine.scheduling.scheduling_rules import SchedulingRules
from python_engine.scheduling.match_scheduler import MatchScheduler, ScheduleResult
from python_engine.sports.badminton import Badminton
from python_engine.sports.football import Football
from python_engine.sports.tennis import Tennis
from python_engine.models import (
    TournamentFormat,
    MatchStatus,
    BracketType,
    Player,
    Tournament,
    TournamentRules,
)
from python_engine.tournament_engine import TournamentEngine


# ---------------------------------------------------------------------------
# Test Helpers & Stubs
# ---------------------------------------------------------------------------

class _MatchStub:
    """Lightweight stub matching the interface expected by the scheduler."""
    _counter = 0

    def __init__(
        self,
        participant1_id: int = 1,
        participant2_id: int = 2,
        is_bye: bool = False,
        status: str = "PENDING",
        source_match1_id: int = -1,
        source_match2_id: int = -1,
        bracket_type: str = "WINNERS_BRACKET",
        round_id: int = 1,
    ):
        _MatchStub._counter += 1
        self.match_id = _MatchStub._counter
        self.participant1_id = participant1_id
        self.participant2_id = participant2_id
        self.is_bye = is_bye
        self.status = status
        self.source_match1_id = source_match1_id
        self.source_match2_id = source_match2_id
        self.bracket_type = bracket_type
        self.round_id = round_id

    @classmethod
    def reset_counter(cls):
        cls._counter = 0


class _RoundStub:
    def __init__(self, matches):
        self.matches = matches


class _TournamentStub:
    def __init__(self, rounds):
        self.rounds = rounds


def _make_venue(
    venue_id: int = 1,
    name: str = "Court 1",
    start: time = time(9, 0),
    end: time = time(18, 0),
    maintenance=None,
) -> Venue:
    return Venue(
        venue_id=venue_id,
        name=name,
        court_number=venue_id,
        daily_start_time=start,
        daily_end_time=end,
        maintenance_windows=maintenance or [],
    )


def _make_rules(
    start: datetime,
    duration: int = 45,
    changeover: int = 10,
    rest: int = 30,
    strategy: str = "PARALLEL",
    daily_start: time = time(9, 0),
    daily_end: time = time(18, 0),
    allow_multi_day: bool = False,
    max_days: int = 30,
    tournament_end: datetime = None,
    participant_availability=None,
) -> SchedulingRules:
    return SchedulingRules(
        match_duration_minutes=duration,
        changeover_minutes=changeover,
        min_rest_minutes=rest,
        tournament_start=start,
        tournament_end=tournament_end,
        daily_start_time=daily_start,
        daily_end_time=daily_end,
        scheduling_strategy=strategy,
        allow_multi_day=allow_multi_day,
        max_days=max_days,
        participant_availability=participant_availability,
    )


# ---------------------------------------------------------------------------
# Test Cases
# ---------------------------------------------------------------------------

class TestSingleVenueSequential(unittest.TestCase):
    """TC-1: Single venue with sequential strategy."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_single_venue_sequential_scheduling(self):
        matches = [
            _MatchStub(participant1_id=1, participant2_id=2),
            _MatchStub(participant1_id=3, participant2_id=4),
            _MatchStub(participant1_id=5, participant2_id=6),
            _MatchStub(participant1_id=7, participant2_id=8),
        ]
        t = _TournamentStub([_RoundStub(matches)])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, changeover=10, rest=0, strategy="SEQUENTIAL")

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 4)
        self.assertEqual(len(result.conflicts), 0)

        sms = sorted(result.scheduled_matches, key=lambda m: m.start_time)
        for i in range(1, len(sms)):
            self.assertGreaterEqual(
                sms[i].start_time,
                sms[i - 1].end_time + timedelta(minutes=10),
                f"Match {sms[i].match_id} does not respect changeover after {sms[i-1].match_id}",
            )
        for sm in result.scheduled_matches:
            self.assertEqual(sm.venue_id, 1)


class TestMultiVenueParallel(unittest.TestCase):
    """TC-2: Multiple venues with parallel strategy."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_multiple_venues_parallel_scheduling(self):
        matches = [
            _MatchStub(participant1_id=i * 2 - 1, participant2_id=i * 2)
            for i in range(1, 9)
        ]
        t = _TournamentStub([_RoundStub(matches)])
        venues = [_make_venue(1, "Court 1"), _make_venue(2, "Court 2")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, changeover=10, rest=0, strategy="PARALLEL")

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 8)
        self.assertEqual(len(result.conflicts), 0)

        sms = sorted(result.scheduled_matches, key=lambda m: (m.start_time, m.venue_id))
        # First two matches run in parallel at the same start time on different venues
        self.assertEqual(sms[0].start_time, sms[1].start_time)
        self.assertNotEqual(sms[0].venue_id, sms[1].venue_id)


class TestParticipantOverlapPrevention(unittest.TestCase):
    """TC-3: Same participant cannot play two matches simultaneously."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_participant_overlap_prevention(self):
        m1 = _MatchStub(participant1_id=1, participant2_id=2)
        m2 = _MatchStub(participant1_id=1, participant2_id=3)
        t = _TournamentStub([_RoundStub([m1, m2])])
        venues = [_make_venue(1, "Court 1"), _make_venue(2, "Court 2")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=45, changeover=5, rest=0, strategy="PARALLEL")

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 2)
        sms = sorted(result.scheduled_matches, key=lambda m: m.start_time)
        # Participant 1 cannot play simultaneously
        self.assertGreaterEqual(sms[1].start_time, sms[0].end_time)


class TestMinimumRestPeriodEnforced(unittest.TestCase):
    """TC-4: Participant must receive minimum rest period between matches."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_minimum_rest_period_enforced(self):
        rest_minutes = 60
        m1 = _MatchStub(participant1_id=10, participant2_id=11)
        m2 = _MatchStub(participant1_id=10, participant2_id=12)
        t = _TournamentStub([_RoundStub([m1, m2])])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start, duration=30, changeover=0, rest=rest_minutes, strategy="SEQUENTIAL"
        )

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 2)
        sms = sorted(result.scheduled_matches, key=lambda m: m.start_time)
        gap = (sms[1].start_time - sms[0].end_time).total_seconds() / 60
        self.assertGreaterEqual(
            gap,
            rest_minutes,
            f"Rest period {gap:.1f}m is less than required {rest_minutes}m.",
        )


class TestVenueOperatingHoursRespected(unittest.TestCase):
    """TC-5: Matches must not exceed daily operating hours."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_venue_operating_hours_respected(self):
        start = datetime(2025, 6, 1, 16, 0)
        matches = [
            _MatchStub(participant1_id=i * 2 - 1, participant2_id=i * 2)
            for i in range(1, 4)
        ]
        t = _TournamentStub([_RoundStub(matches)])
        venue = _make_venue(1, "Court 1", start=time(9, 0), end=time(18, 0))
        rules = _make_rules(
            start,
            duration=60,
            changeover=10,
            rest=0,
            strategy="SEQUENTIAL",
            daily_start=time(9, 0),
            daily_end=time(18, 0),
            allow_multi_day=False,
        )

        result = MatchScheduler().schedule(t, [venue], rules)

        # All scheduled matches must end by or at 18:00
        for sm in result.scheduled_matches:
            self.assertLessEqual(sm.end_time.time(), time(18, 0))


class TestVenueMaintenanceWindowAvoided(unittest.TestCase):
    """TC-6: Matches must not be scheduled during maintenance."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_venue_maintenance_window_avoided(self):
        maint_start = datetime(2025, 6, 1, 11, 0)
        maint_end = datetime(2025, 6, 1, 12, 0)
        venue = Venue(
            venue_id=1,
            name="Court 1",
            daily_start_time=time(9, 0),
            daily_end_time=time(18, 0),
            maintenance_windows=[(maint_start, maint_end)],
        )
        matches = [
            _MatchStub(participant1_id=i * 2 - 1, participant2_id=i * 2)
            for i in range(1, 5)
        ]
        t = _TournamentStub([_RoundStub(matches)])
        start = datetime(2025, 6, 1, 10, 30)
        rules = _make_rules(start, duration=30, changeover=0, rest=0, strategy="SEQUENTIAL")

        result = MatchScheduler().schedule(t, [venue], rules)

        for sm in result.scheduled_matches:
            overlaps = sm.start_time < maint_end and sm.end_time > maint_start
            self.assertFalse(overlaps, f"Match {sm.match_id} overlaps maintenance.")


class TestByeMatchesSkipped(unittest.TestCase):
    """TC-7: BYE matches must not consume physical venue or time slot."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_bye_matches_skipped(self):
        real_match = _MatchStub(participant1_id=1, participant2_id=2)
        bye_match = _MatchStub(participant1_id=3, participant2_id=-1, is_bye=True)
        t = _TournamentStub([_RoundStub([real_match, bye_match])])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, rest=0)

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 1)
        scheduled_ids = {sm.match_id for sm in result.scheduled_matches}
        self.assertNotIn(bye_match.match_id, scheduled_ids)


class TestUnresolvedDependencyDeferred(unittest.TestCase):
    """TC-8: Match with uncompleted source match is placed in unscheduled list."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_unresolved_dependency_deferred(self):
        source = _MatchStub(participant1_id=1, participant2_id=2, status="PENDING")
        dependent = _MatchStub(
            participant1_id=3,
            participant2_id=4,
            source_match1_id=source.match_id,
        )
        t = _TournamentStub([_RoundStub([source, dependent])])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, rest=0)

        result = MatchScheduler().schedule(t, venues, rules)

        scheduled_ids = {sm.match_id for sm in result.scheduled_matches}
        self.assertIn(source.match_id, scheduled_ids)
        self.assertNotIn(dependent.match_id, scheduled_ids)
        unscheduled_ids = {
            getattr(m, "match_id", getattr(m, "id", -1))
            for m in result.unscheduled_matches
        }
        self.assertIn(dependent.match_id, unscheduled_ids)


class TestResetFinalDeferred(unittest.TestCase):
    """TC-9: Double Elimination Reset Final is always deferred."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_reset_final_deferred(self):
        normal = _MatchStub(participant1_id=1, participant2_id=2)
        reset = _MatchStub(participant1_id=1, participant2_id=2, bracket_type="RESET_FINAL")
        t = _TournamentStub([_RoundStub([normal, reset])])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, rest=0)

        result = MatchScheduler().schedule(t, venues, rules)

        scheduled_ids = {sm.match_id for sm in result.scheduled_matches}
        self.assertIn(normal.match_id, scheduled_ids)
        self.assertNotIn(reset.match_id, scheduled_ids)

        deferred_ids = {
            getattr(m, "match_id", getattr(m, "id", -1))
            for m in result.deferred_matches
        }
        self.assertIn(reset.match_id, deferred_ids)


class TestSwissRoundDependency(unittest.TestCase):
    """TC-10: Swiss Round N+1 matches cannot be scheduled until Round N completes."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_swiss_round_dependency(self):
        r1_m1 = _MatchStub(participant1_id=1, participant2_id=2, status="PENDING", round_id=1)
        r1_m2 = _MatchStub(participant1_id=3, participant2_id=4, status="PENDING", round_id=1)
        r2_m1 = _MatchStub(
            participant1_id=-1,
            participant2_id=-1,
            source_match1_id=r1_m1.match_id,
            source_match2_id=r1_m2.match_id,
            round_id=2,
        )
        t = _TournamentStub([_RoundStub([r1_m1, r1_m2]), _RoundStub([r2_m1])])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=45, rest=0)

        result = MatchScheduler().schedule(t, venues, rules)

        scheduled_ids = {sm.match_id for sm in result.scheduled_matches}
        self.assertIn(r1_m1.match_id, scheduled_ids)
        self.assertIn(r1_m2.match_id, scheduled_ids)

        # Round 2 match must be deferred or unscheduled
        deferred_and_unscheduled = {
            getattr(m, "match_id", getattr(m, "id", -1))
            for m in result.deferred_matches + result.unscheduled_matches
        }
        self.assertIn(r2_m1.match_id, deferred_and_unscheduled)


class TestSportDurationOverride(unittest.TestCase):
    """TC-11: Sport defaults define duration but organizer rules can override."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_sport_duration_override(self):
        matches = [_MatchStub(participant1_id=1, participant2_id=2)]
        t = _TournamentStub([_RoundStub(matches)])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)

        rules_badminton = SchedulingRules.from_sport(Badminton(), tournament_start=start)
        result_b = MatchScheduler().schedule(t, venues, rules_badminton)

        _MatchStub.reset_counter()
        matches2 = [_MatchStub(participant1_id=1, participant2_id=2)]
        t2 = _TournamentStub([_RoundStub(matches2)])

        rules_football = SchedulingRules.from_sport(Football(), tournament_start=start)
        result_f = MatchScheduler().schedule(t2, venues, rules_football)

        self.assertEqual(result_b.scheduled_matches[0].duration_minutes, 45)
        self.assertEqual(result_f.scheduled_matches[0].duration_minutes, 90)


class TestImpossibleScheduleReportsConflict(unittest.TestCase):
    """TC-12: Impossible scheduling scenarios report informative conflict messages."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_impossible_schedule_reports_conflict(self):
        # Match duration 60m but venue only open 09:00 - 09:30 (30m)
        venue = Venue(
            venue_id=1,
            name="Small Court",
            daily_start_time=time(9, 0),
            daily_end_time=time(9, 30),
        )
        matches = [_MatchStub(participant1_id=1, participant2_id=2)]
        t = _TournamentStub([_RoundStub(matches)])
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start,
            duration=60,
            rest=0,
            strategy="PARALLEL",
            daily_start=time(9, 0),
            daily_end=time(9, 30),
            allow_multi_day=False,
        )

        result = MatchScheduler().schedule(t, [venue], rules)

        self.assertEqual(len(result.scheduled_matches), 0)
        self.assertGreater(len(result.conflicts), 0)
        self.assertIn("1", result.conflicts[0])


class TestScheduleResultJsonSerialization(unittest.TestCase):
    """TC-13: ScheduleResult JSON serialization round-trip."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_schedule_result_json_serialization(self):
        matches = [_MatchStub(participant1_id=1, participant2_id=2)]
        t = _TournamentStub([_RoundStub(matches)])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(start, duration=30, rest=0)

        result = MatchScheduler().schedule(t, venues, rules)

        json_str = result.to_json()
        self.assertIsInstance(json_str, str)

        data = json.loads(json_str)
        self.assertIn("scheduledMatches", data)
        self.assertIn("unscheduledMatches", data)
        self.assertIn("deferredMatches", data)
        self.assertIn("conflicts", data)
        self.assertIn("venueUtilization", data)
        self.assertIn("totalDurationMinutes", data)
        self.assertIn("startTime", data)
        self.assertIn("endTime", data)

        # Verify from_dict reconstruction
        restored = ScheduleResult.from_dict(data)
        self.assertEqual(len(restored.scheduled_matches), 1)
        self.assertEqual(restored.scheduled_matches[0].match_id, 1)
        self.assertEqual(restored.total_duration_minutes, result.total_duration_minutes)


class TestVenueUtilizationCalculation(unittest.TestCase):
    """TC-14: Venue utilization is correctly calculated."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_venue_utilization_calculation(self):
        # 1 venue, open 09:00 - 18:00 (540m), 1 match of 60m -> util = 60/540 * 100 ≈ 11.11%
        matches = [_MatchStub(participant1_id=1, participant2_id=2)]
        t = _TournamentStub([_RoundStub(matches)])
        venue = _make_venue(1, "Court 1", start=time(9, 0), end=time(18, 0))
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start,
            duration=60,
            rest=0,
            strategy="SEQUENTIAL",
            daily_start=time(9, 0),
            daily_end=time(18, 0),
        )

        result = MatchScheduler().schedule(t, [venue], rules)

        self.assertIn(1, result.venue_utilization)
        util = result.venue_utilization[1]
        self.assertAlmostEqual(util, (60 / 540) * 100.0, delta=1.0)


class TestChangeoverTimeRespected(unittest.TestCase):
    """TC-15: Consecutive matches at same venue enforce changeover gap."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_changeover_time_respected(self):
        changeover = 15
        duration = 30
        matches = [
            _MatchStub(participant1_id=1, participant2_id=2),
            _MatchStub(participant1_id=3, participant2_id=4),
        ]
        t = _TournamentStub([_RoundStub(matches)])
        venues = [_make_venue(1, "Court 1")]
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start, duration=duration, changeover=changeover, rest=0, strategy="SEQUENTIAL"
        )

        result = MatchScheduler().schedule(t, venues, rules)

        self.assertEqual(len(result.scheduled_matches), 2)
        sms = sorted(result.scheduled_matches, key=lambda m: m.start_time)
        gap = (sms[1].start_time - sms[0].end_time).total_seconds() / 60
        self.assertGreaterEqual(gap, changeover)


class TestMultiDayScheduling(unittest.TestCase):
    """TC-16: Matches automatically spill over to subsequent days."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_multi_day_scheduling(self):
        # 1 venue, open 09:00 - 12:00 (3 hours). Matches 60m + 10m changeover.
        # Max 2 matches per day: (09:00-10:00, 10:10-11:10). Match 3 spills to Day 2 at 09:00.
        matches = [
            _MatchStub(participant1_id=1, participant2_id=2),
            _MatchStub(participant1_id=3, participant2_id=4),
            _MatchStub(participant1_id=5, participant2_id=6),
        ]
        t = _TournamentStub([_RoundStub(matches)])
        venue = _make_venue(1, "Court 1", start=time(9, 0), end=time(12, 0))
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start,
            duration=60,
            changeover=10,
            rest=0,
            strategy="SEQUENTIAL",
            daily_start=time(9, 0),
            daily_end=time(12, 0),
            allow_multi_day=True,
            max_days=5,
        )

        result = MatchScheduler().schedule(t, [venue], rules)

        self.assertEqual(len(result.scheduled_matches), 3)
        sms = sorted(result.scheduled_matches, key=lambda m: m.start_time)
        # Match 1 & 2 on June 1
        self.assertEqual(sms[0].start_time.date(), date(2025, 6, 1))
        self.assertEqual(sms[1].start_time.date(), date(2025, 6, 1))
        # Match 3 must be on June 2
        self.assertEqual(sms[2].start_time.date(), date(2025, 6, 2))
        self.assertEqual(sms[2].start_time.time(), time(9, 0))


class TestParticipantAvailabilityWindows(unittest.TestCase):
    """TC-17: Matches respect organizer-supplied participant availability."""

    def setUp(self):
        _MatchStub.reset_counter()

    def test_participant_availability_windows(self):
        # Player 1 is only available from 14:00 to 16:00
        avail = {
            1: [(datetime(2025, 6, 1, 14, 0), datetime(2025, 6, 1, 16, 0))]
        }
        match = _MatchStub(participant1_id=1, participant2_id=2)
        t = _TournamentStub([_RoundStub([match])])
        venue = _make_venue(1, "Court 1", start=time(9, 0), end=time(18, 0))
        start = datetime(2025, 6, 1, 9, 0)
        rules = _make_rules(
            start,
            duration=45,
            rest=0,
            participant_availability=avail,
        )

        result = MatchScheduler().schedule(t, [venue], rules)

        self.assertEqual(len(result.scheduled_matches), 1)
        sm = result.scheduled_matches[0]
        self.assertGreaterEqual(sm.start_time, datetime(2025, 6, 1, 14, 0))
        self.assertLessEqual(sm.end_time, datetime(2025, 6, 1, 16, 0))


class TestTournamentEngineIntegration(unittest.TestCase):
    """TC-18 & TC-19: Integration tests with TournamentEngine formats."""

    def setUp(self):
        self.engine = TournamentEngine()

    def test_double_elimination_integration_scheduling(self):
        """Test scheduling fixtures generated by TournamentEngine for Double Elimination."""
        rules = TournamentRules(
            points_for_win=1.0,
            format=TournamentFormat.DOUBLE_ELIMINATION,
        )
        tournament = Tournament(
            1, "DE Open", "Badminton", "Men's Singles", rules
        )
        for i in range(1, 5):
            tournament.add_participant(Player(i, f"Player {i}", i))

        self.engine.generate_fixtures(tournament)

        venues = [_make_venue(1, "Court 1"), _make_venue(2, "Court 2")]
        start = datetime(2025, 6, 1, 9, 0)
        sched_rules = SchedulingRules.from_sport(
            Badminton(),
            tournament_start=start,
            scheduling_strategy="PARALLEL",
        )

        result = MatchScheduler().schedule(tournament, venues, sched_rules)

        # WB Round 1 matches have known participants and no dependencies -> scheduled
        self.assertEqual(len(result.scheduled_matches), 2)
        # Reset Final must be in deferred_matches
        self.assertGreaterEqual(len(result.deferred_matches), 1)
        # Downstream matches (WB Final, LB matches, GF) must be in unscheduled
        self.assertGreater(len(result.unscheduled_matches), 0)

    def test_swiss_system_integration_scheduling(self):
        """Test scheduling fixtures generated by TournamentEngine for Swiss format."""
        rules = TournamentRules(
            points_for_win=1.0,
            points_for_draw=0.5,
            format=TournamentFormat.SWISS,
            swiss_rounds=2,
        )
        tournament = Tournament(
            2, "Swiss Open", "Tennis", "Singles", rules
        )
        for i in range(1, 5):
            tournament.add_participant(Player(i, f"Player {i}", i))

        self.engine.generate_fixtures(tournament)

        venues = [_make_venue(1, "Court 1"), _make_venue(2, "Court 2")]
        start = datetime(2025, 6, 1, 9, 0)
        sched_rules = SchedulingRules.from_sport(
            Tennis(),
            tournament_start=start,
            scheduling_strategy="PARALLEL",
        )

        result = MatchScheduler().schedule(tournament, venues, sched_rules)

        # Round 1 has 2 matches (4 players) -> both scheduled
        self.assertEqual(len(result.scheduled_matches), 2)
        self.assertEqual(len(result.conflicts), 0)


if __name__ == "__main__":
    unittest.main()
