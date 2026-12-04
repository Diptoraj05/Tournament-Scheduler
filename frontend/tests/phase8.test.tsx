import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockPreviewAdapter } from '../src/api/mockAdapter';
import { ScheduleTimelineView } from '../src/components/schedule/ScheduleTimelineView';
import { VenueManagerPanel } from '../src/components/schedule/VenueManagerPanel';
import type { ScheduledMatch, SchedulingRules, Venue } from '../src/types/scheduling';
import type { Match, PlayerParticipant, Tournament } from '../src/types/tournament';
import {
  createDefaultSchedulingRules,
  detectScheduleConflicts,
  generatePreviewSchedule,
  removeScheduledMatchAssignment,
  updateScheduledMatchAssignment,
  validateSchedulingRules,
  validateVenue,
} from '../src/utils/schedulingPreview';

function makePlayers(count: number): PlayerParticipant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Player ${i + 1}`,
    type: 'PLAYER',
    ranking: i + 1,
    rating: 1600 - i * 50,
    rankingValue: i + 1,
  }));
}

function makeVenue(id: number, overrides: Partial<Venue> = {}): Venue {
  return {
    venueId: id,
    name: `Court ${id}`,
    courtNumber: id,
    dailyStartTime: '09:00:00',
    dailyEndTime: '18:00:00',
    maintenanceWindows: [],
    ...overrides,
  };
}

function makeMatch(overrides: Partial<Match>): Match {
  return {
    matchId: 1,
    roundId: 1,
    matchNumber: 1,
    participant1Id: 1,
    participant2Id: 2,
    sourceMatch1Id: -1,
    sourceMatch2Id: -1,
    winnerId: -1,
    loserId: -1,
    status: 'SCHEDULED',
    bracketType: 'MAIN',
    winnerDestinationMatchId: -1,
    loserDestinationMatchId: -1,
    loserDestinationSlot: 1,
    isBye: false,
    scoreData: {},
    ...overrides,
  };
}

function makeTournament(overrides: Partial<Tournament> = {}): Tournament {
  return {
    tournamentId: 90,
    name: 'Test Scheduling Open',
    sport: 'Badminton',
    category: 'Open Singles',
    status: 'ONGOING',
    rules: {
      format: 'SINGLE_ELIMINATION',
      matchFormat: 'BEST_OF_3',
      pointsPerGame: 21,
      winBy: 2,
      maximumPoints: 30,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 30,
      matchDurationMinutes: 45,
      tieBreakMethod: 'POINT_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: true,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
      customRules: { startDate: '2026-12-10' },
    },
    participants: makePlayers(4),
    rounds: [
      {
        roundId: 1,
        tournamentId: 90,
        roundNumber: 1,
        roundName: 'Semifinals',
        bracketType: 'MAIN',
        matches: [
          makeMatch({ matchId: 1, roundId: 1, matchNumber: 1, participant1Id: 1, participant2Id: 4 }),
          makeMatch({ matchId: 2, roundId: 1, matchNumber: 2, participant1Id: 2, participant2Id: 3 }),
        ],
      },
      {
        roundId: 2,
        tournamentId: 90,
        roundNumber: 2,
        roundName: 'Final',
        bracketType: 'MAIN',
        matches: [
          makeMatch({
            matchId: 3,
            roundId: 2,
            matchNumber: 1,
            participant1Id: -1,
            participant2Id: -1,
            sourceMatch1Id: 1,
            sourceMatch2Id: 2,
            status: 'PENDING',
          }),
        ],
      },
    ],
    standings: [],
    groups: [],
    ...overrides,
  };
}

test('Venue creation/editing validation and VenueManagerPanel rendering work cleanly', () => {
  const v1 = makeVenue(1, { name: 'Main Arena' });
  const v2 = makeVenue(2, {
    name: 'Court 2',
    maintenanceWindows: [['2026-12-10T12:00:00', '2026-12-10T13:00:00']],
  });

  assert.equal(validateVenue(v2, [v1]).valid, true);
  assert.equal(validateVenue(makeVenue(1, { name: 'Dup ID' }), [v1]).valid, false);
  assert.equal(
    validateVenue(makeVenue(3, { dailyStartTime: '19:00:00', dailyEndTime: '18:00:00' }), [v1]).valid,
    false,
  );
  assert.equal(
    validateVenue(
      makeVenue(3, { maintenanceWindows: [['2026-12-10T14:00:00', '2026-12-10T13:00:00']] }),
      [v1],
    ).valid,
    false,
  );

  const html = renderToStaticMarkup(
    React.createElement(VenueManagerPanel, {
      venues: [v1, v2],
      onChangeVenues: () => {},
    }),
  );
  assert.match(html, /Main Arena/);
  assert.match(html, /Maintenance Windows: 1/);
});

test('SchedulingRules validation rejects invalid timing and strategy inputs', () => {
  const t = makeTournament();
  const base = createDefaultSchedulingRules(t, 2);
  assert.equal(validateSchedulingRules(base).valid, true);

  assert.equal(validateSchedulingRules({ ...base, matchDurationMinutes: 0 }).valid, false);
  assert.equal(validateSchedulingRules({ ...base, changeoverMinutes: -5 }).valid, false);
  assert.equal(validateSchedulingRules({ ...base, minRestMinutes: -1 }).valid, false);
  assert.equal(validateSchedulingRules({ ...base, tournamentStart: null }).valid, false);
  assert.equal(
    validateSchedulingRules({
      ...base,
      dailyStartTime: '18:00:00',
      dailyEndTime: '09:00:00',
    }).valid,
    false,
  );
  assert.equal(
    validateSchedulingRules({
      ...base,
      tournamentEnd: '2026-12-09T18:00:00',
    }).valid,
    false,
  );
});

test('Successful scheduling works across PARALLEL and SEQUENTIAL strategies and renders ScheduleTimelineView', () => {
  const t = makeTournament();
  const venues = [makeVenue(1), makeVenue(2)];
  const parallelRules = createDefaultSchedulingRules(t, 2);

  const parallelOutcome = generatePreviewSchedule(t, venues, parallelRules);
  assert.equal(parallelOutcome.ok, true);
  if (!parallelOutcome.ok) return;

  const pRes = parallelOutcome.scheduleResult;
  assert.equal(pRes.scheduledMatches.length, 2);
  assert.equal(pRes.unscheduledMatches.length, 1); // Final has unmet feeders
  assert.equal(pRes.conflicts.length, 0);
  // Both semis run simultaneously on Venue 1 and Venue 2 at 09:00
  assert.equal(pRes.scheduledMatches[0].startTime, '2026-12-10T09:00:00');
  assert.equal(pRes.scheduledMatches[1].startTime, '2026-12-10T09:00:00');
  assert.notEqual(pRes.scheduledMatches[0].venueId, pRes.scheduledMatches[1].venueId);

  const sequentialRules: SchedulingRules = {
    ...parallelRules,
    schedulingStrategy: 'SEQUENTIAL',
  };
  const seqOutcome = generatePreviewSchedule(t, venues, sequentialRules);
  assert.equal(seqOutcome.ok, true);
  if (!seqOutcome.ok) return;
  assert.equal(seqOutcome.scheduleResult.scheduledMatches[0].venueId, 1);
  assert.equal(seqOutcome.scheduleResult.scheduledMatches[1].venueId, 1);
  // 09:00 + 45m match + 10m changeover = 09:55
  assert.equal(seqOutcome.scheduleResult.scheduledMatches[1].startTime, '2026-12-10T09:55:00');

  const html = renderToStaticMarkup(
    React.createElement(ScheduleTimelineView, {
      scheduleResult: pRes,
      venues,
      rules: parallelRules,
      participants: t.participants,
      matchLabelMap: new Map([
        [1, 'Semifinals'],
        [2, 'Semifinals'],
        [3, 'Final'],
      ]),
      onUpdateAssignment: () => {},
      onRemoveAssignment: () => {},
    }),
  );
  assert.match(html, /Venue Utilization/);
  assert.match(html, /Match #1/);
  assert.match(html, /Unscheduled Matches \(1\)/);
});

test('Venue overlap, changeover, maintenance, and participant rest conflicts are detected', () => {
  const t = makeTournament();
  const venues = [
    makeVenue(1, {
      maintenanceWindows: [['2026-12-10T11:00:00', '2026-12-10T12:00:00']],
    }),
    makeVenue(2),
  ];
  const rules = createDefaultSchedulingRules(t, 2);

  const sm1: ScheduledMatch = {
    matchId: 1,
    roundId: 1,
    venueId: 1,
    venueName: 'Court 1',
    startTime: '2026-12-10T09:00:00',
    endTime: '2026-12-10T09:45:00',
    durationMinutes: 45,
    participant1Id: 1,
    participant2Id: 4,
    status: 'SCHEDULED',
  };
  // Overlap on Venue 1 AND Participant #1 conflict
  const sm2Overlap: ScheduledMatch = {
    matchId: 2,
    roundId: 1,
    venueId: 1,
    venueName: 'Court 1',
    startTime: '2026-12-10T09:30:00',
    endTime: '2026-12-10T10:15:00',
    durationMinutes: 45,
    participant1Id: 1,
    participant2Id: 3,
    status: 'SCHEDULED',
  };
  // Overlaps maintenance window 11:00-12:00
  const sm3Maint: ScheduledMatch = {
    matchId: 3,
    roundId: 2,
    venueId: 1,
    venueName: 'Court 1',
    startTime: '2026-12-10T11:15:00',
    endTime: '2026-12-10T12:00:00',
    durationMinutes: 45,
    participant1Id: 2,
    participant2Id: 5,
    status: 'SCHEDULED',
  };

  const report = detectScheduleConflicts([sm1, sm2Overlap, sm3Maint], venues, rules);
  const types = new Set(report.conflictDetails.map((d) => d.type));
  assert.equal(types.has('VENUE_OVERLAP'), true);
  assert.equal(types.has('PARTICIPANT_OVERLAP'), true);
  assert.equal(types.has('MAINTENANCE_WINDOW'), true);

  // Rest violation without direct overlap (09:45 end -> 10:00 start violates 30m minRestMinutes)
  const smRestViolation: ScheduledMatch = {
    ...sm2Overlap,
    venueId: 2,
    venueName: 'Court 2',
    startTime: '2026-12-10T10:00:00',
    endTime: '2026-12-10T10:45:00',
  };
  const restReport = detectScheduleConflicts([sm1, smRestViolation], venues, rules);
  assert.equal(restReport.conflictDetails.some((d) => d.type === 'REST_VIOLATION'), true);
});

test('Multi-day scheduling distributes matches across days and single-day cap rejects overflow', () => {
  const t = makeTournament({
    participants: makePlayers(6),
    rounds: [
      {
        roundId: 1,
        tournamentId: 90,
        roundNumber: 1,
        roundName: 'Round 1',
        bracketType: 'ROUND_ROBIN',
        matches: [
          makeMatch({ matchId: 1, participant1Id: 1, participant2Id: 2 }),
          makeMatch({ matchId: 2, participant1Id: 3, participant2Id: 4 }),
          makeMatch({ matchId: 3, participant1Id: 5, participant2Id: 6 }),
        ],
      },
    ],
  });

  // Short 2-hour window (09:00-11:00) on 1 court: fits 2 matches on Day 1 (09:00, 09:55), 3rd must move to Day 2
  const singleVenue = [makeVenue(1, { dailyStartTime: '09:00:00', dailyEndTime: '11:00:00' })];
  const baseRules: SchedulingRules = {
    ...createDefaultSchedulingRules(t, 1),
    dailyStartTime: '09:00:00',
    dailyEndTime: '11:00:00',
    allowMultiDay: true,
    maxDays: 5,
  };

  const multiDay = generatePreviewSchedule(t, singleVenue, baseRules);
  assert.equal(multiDay.ok, true);
  if (!multiDay.ok) return;
  assert.equal(multiDay.scheduleResult.scheduledMatches.length, 3);
  assert.equal(
    multiDay.scheduleResult.scheduledMatches[2].startTime,
    '2026-12-11T09:00:00',
  );

  const singleDayOnly = generatePreviewSchedule(t, singleVenue, {
    ...baseRules,
    allowMultiDay: false,
  });
  assert.equal(singleDayOnly.ok, true);
  if (!singleDayOnly.ok) return;
  assert.equal(singleDayOnly.scheduleResult.scheduledMatches.length, 2);
  assert.equal(singleDayOnly.scheduleResult.unscheduledMatches.length, 1);
  assert.equal(singleDayOnly.scheduleResult.conflicts.length, 1);
});

test('Deferred RESET_FINAL, BYE skip, manual edit/unassign, and MockPreviewAdapter persistence work together', async () => {
  const adapter = new MockPreviewAdapter();
  const listRes = await adapter.listTournaments();
  assert.equal(listRes.success, true);
  if (!listRes.success) return;

  // Tournament #1 has a completed match, a scheduled match, and a final with an unmet feeder
  const t1 = listRes.data.find((t) => t.tournamentId === 1)!;
  const deReset = makeMatch({
    matchId: 99,
    roundId: 2,
    participant1Id: -1,
    participant2Id: -1,
    bracketType: 'RESET_FINAL',
    status: 'PENDING',
  });
  const byeMatch = makeMatch({
    matchId: 98,
    roundId: 1,
    participant1Id: 101,
    participant2Id: -1,
    isBye: true,
    winnerId: 101,
    status: 'COMPLETED',
  });
  const augmentedTournament: Tournament = {
    ...t1,
    rounds: [
      { ...t1.rounds[0], matches: [...t1.rounds[0].matches, byeMatch] },
      { ...t1.rounds[1], matches: [...t1.rounds[1].matches, deReset] },
    ],
  };

  const ws = adapter.getScheduleWorkspace(augmentedTournament);
  const schedRes = await adapter.scheduleMatches({
    tournament: augmentedTournament,
    venues: ws.venues,
    rules: ws.rules,
  });

  assert.equal(schedRes.success, true);
  assert.equal(schedRes.source, 'mock-preview');
  if (!schedRes.success) return;

  const result = schedRes.data.scheduleResult;
  // BYE (98) skipped, RESET_FINAL (99) deferred, Final (3) unscheduled, Matches 1 & 2 scheduled
  assert.equal(result.scheduledMatches.some((m) => m.matchId === 98), false);
  assert.equal(result.deferredMatches.some((m) => m.matchId === 99), true);
  assert.equal(result.unscheduledMatches.some((m) => m.matchId === 3), true);

  // Verify MockPreviewAdapter persisted the schedule workspace
  const persisted = adapter.getScheduleWorkspace(augmentedTournament);
  assert.ok(persisted.scheduleResult);
  assert.equal(persisted.scheduleResult?.scheduledMatches.length, result.scheduledMatches.length);

  // Edit an assignment and unassign another, then save back into MockPreviewAdapter
  const targetMatch = persisted.scheduleResult!.scheduledMatches[0];
  const editedResult = updateScheduledMatchAssignment(
    persisted.scheduleResult!,
    {
      ...targetMatch,
      venueId: ws.venues[1].venueId,
      startTime: '2026-12-12T10:00:00',
      endTime: '2026-12-12T10:45:00',
    },
    ws.venues,
    ws.rules,
  );
  const unassignedResult = removeScheduledMatchAssignment(
    editedResult,
    targetMatch.matchId,
    ws.venues,
    ws.rules,
  );
  assert.equal(
    unassignedResult.unscheduledMatches.some(
      (u) => u.matchId === targetMatch.matchId && u.reason === 'manually_unassigned',
    ),
    true,
  );

  adapter.saveScheduleWorkspace(augmentedTournament.tournamentId, {
    ...persisted,
    scheduleResult: unassignedResult,
  });
  const afterSave = adapter.getScheduleWorkspace(augmentedTournament);
  assert.equal(
    afterSave.scheduleResult?.scheduledMatches.some((m) => m.matchId === targetMatch.matchId),
    false,
  );
});
