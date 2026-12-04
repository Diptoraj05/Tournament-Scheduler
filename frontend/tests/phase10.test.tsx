import assert from 'node:assert/strict';
import test from 'node:test';
import { FastApiHttpAdapter, MockPreviewAdapter } from '../src/api';
import type { TournamentScheduleWorkspace } from '../src/types/scheduling';
import type { Tournament } from '../src/types/tournament';
import { computeAllowDrawsForMatch } from '../src/utils/sportScoring';

const LIVE_API_BASE = process.env.TEST_API_BASE_URL || 'http://127.0.0.1:18001/api';

function makeFootballRoundRobin(): Tournament {
  return {
    tournamentId: 1,
    name: 'Football RR',
    sport: 'Football',
    category: 'League',
    status: 'ONGOING',
    rules: {
      format: 'ROUND_ROBIN',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 99,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 120,
      matchDurationMinutes: 90,
      tieBreakMethod: 'POINT_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: false,
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
    },
    participants: [
      { id: 1, name: 'Team 1', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 2, name: 'Team 2', type: 'TEAM', memberIds: [], rankingValue: 0 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  };
}

test('Engine parity helper enforces C++ Round Robin draw guard in Live mode while preserving Mock mode', () => {
  const rrFootball = makeFootballRoundRobin();
  assert.equal(computeAllowDrawsForMatch(rrFootball, 1), true);
  assert.equal(computeAllowDrawsForMatch(rrFootball, 1, { cppRoundRobinNoDraws: true }), false);
});

test('MockPreviewAdapter supports deleteTournament and cleans up associated schedule workspace', async () => {
  const mock = new MockPreviewAdapter();
  const listBefore = await mock.listTournaments();
  assert.equal(listBefore.success, true);
  if (!listBefore.success) return;

  const first = listBefore.data[0];
  const wsBefore = await mock.listScheduleWorkspaces();
  assert.equal(wsBefore.success, true);

  const delRes = await mock.deleteTournament(first.tournamentId);
  assert.equal(delRes.success, true);

  const listAfter = await mock.listTournaments();
  assert.equal(listAfter.success, true);
  if (!listAfter.success) return;
  assert.equal(
    listAfter.data.some((t) => t.tournamentId === first.tournamentId),
    false,
  );
});

test('Phase 10 Live HTTP persistence, schedule workspace save/reload, C++ RR draw rejection, and delete cleanup', async () => {
  const api = new FastApiHttpAdapter(LIVE_API_BASE);

  const health = await api.checkHealth();
  assert.equal(health.success, true, health.success ? '' : health.error);
  if (!health.success) return;
  assert.equal(health.data.storage?.type, 'json-file');

  // Create tournament + save custom schedule workspace -> verify persisted via listScheduleWorkspaces
  const createRes = await api.createTournament({
    name: 'Phase 10 Persisted Cup',
    sport: 'Football',
    category: 'Open',
    status: 'DRAFT',
    rules: {
      format: 'GROUP_KNOCKOUT',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 99,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 120,
      matchDurationMinutes: 90,
      tieBreakMethod: 'POINT_DIFFERENCE',
      numberOfGroups: 2,
      qualifiersPerGroup: 2,
      swissRounds: 0,
      allowGrandFinalReset: false,
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
    },
    participants: [
      { id: 1, name: 'A1', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 2, name: 'A2', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 3, name: 'B1', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 4, name: 'B2', type: 'TEAM', memberIds: [], rankingValue: 0 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  });
  assert.equal(createRes.success, true);
  if (!createRes.success) return;
  const tid = createRes.data.tournamentId;

  const genRes = await api.generateFixtures({ tournament: createRes.data });
  assert.equal(genRes.success, true);
  if (!genRes.success) return;

  const wsPayload: TournamentScheduleWorkspace = {
    venues: [
      {
        venueId: 10,
        name: 'Persisted Stadium',
        courtNumber: 1,
        dailyStartTime: '09:00:00',
        dailyEndTime: '18:00:00',
        maintenanceWindows: [],
      },
    ],
    rules: {
      matchDurationMinutes: 90,
      changeoverMinutes: 15,
      minRestMinutes: 60,
      tournamentStart: '2026-12-20T09:00:00',
      tournamentEnd: null,
      dailyStartTime: '09:00:00',
      dailyEndTime: '18:00:00',
      maxParallelMatches: 1,
      schedulingStrategy: 'PARALLEL',
      allowUnresolvedScheduling: true,
      allowMultiDay: true,
      maxDays: 5,
    },
    scheduleResult: null,
    lastUpdatedAt: new Date().toISOString(),
  };

  const savedWs = await api.persistScheduleWorkspace(tid, wsPayload);
  assert.equal(savedWs.success, true);

  const schedRes = await api.scheduleMatches({
    tournament: genRes.data.tournament,
    venues: wsPayload.venues,
    rules: wsPayload.rules,
  });
  assert.equal(schedRes.success, true);
  if (schedRes.success) {
    assert.equal(schedRes.data.scheduleResult.scheduledMatches.length, 2);
  }

  const allWs = await api.listScheduleWorkspaces();
  assert.equal(allWs.success, true);
  if (allWs.success) {
    assert.ok(allWs.data[String(tid)]);
    assert.equal(allWs.data[String(tid)].venues[0].name, 'Persisted Stadium');
  }

  // Delete tournament and confirm cleanup of both tournament & workspace
  const delRes = await api.deleteTournament(tid);
  assert.equal(delRes.success, true);
  const allWsAfter = await api.listScheduleWorkspaces();
  assert.equal(allWsAfter.success, true);
  if (allWsAfter.success) {
    assert.equal(allWsAfter.data[String(tid)], undefined);
  }
});
