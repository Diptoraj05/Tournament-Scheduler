import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FastApiHttpAdapter, MockPreviewAdapter, getTournamentService } from '../src/api';
import { ModeBanner } from '../src/components/common/ModeBanner';
import { TournamentProvider } from '../src/state/TournamentContext';

const LIVE_API_BASE = process.env.TEST_API_BASE_URL || 'http://127.0.0.1:18000/api';

test('FastApiHttpAdapter handles disconnected server cleanly without faking responses', async () => {
  const disconnected = new FastApiHttpAdapter('http://127.0.0.1:18999/api');
  const health = await disconnected.checkHealth();
  assert.equal(health.success, false);
  assert.equal(health.source, 'fastapi-bridge');
  assert.equal(health.code, 'BRIDGE_UNAVAILABLE');

  const list = await disconnected.listTournaments();
  assert.equal(list.success, false);
  assert.equal(list.source, 'fastapi-bridge');
  assert.equal(list.code, 'BRIDGE_UNAVAILABLE');
});

test('Adapter factory distinguishes MockPreviewAdapter vs FastApiHttpAdapter and ModeBanner renders cleanly', async () => {
  const mockSvc = getTournamentService('mock-preview');
  const httpSvc = getTournamentService('fastapi-bridge');
  assert.equal(mockSvc instanceof MockPreviewAdapter, true);
  assert.equal(httpSvc instanceof FastApiHttpAdapter, true);

  const mockHealth = await mockSvc.checkHealth?.();
  assert.ok(mockHealth?.success);
  assert.equal(mockHealth.data.status, 'preview-only');

  const html = renderToStaticMarkup(
    React.createElement(TournamentProvider, null, React.createElement(ModeBanner)),
  );
  assert.match(html, /Mock Preview Adapter Active/);
  assert.match(html, /Connect Live HTTP API/);
});

test('Live frontend FastApiHttpAdapter communicates end-to-end with FastAPI + C++ + Python engines', async () => {
  const api = new FastApiHttpAdapter(LIVE_API_BASE);

  const health = await api.checkHealth();
  assert.equal(health.success, true, health.success ? '' : health.error);
  if (!health.success) return;
  assert.equal(health.source, 'fastapi-bridge');
  assert.equal(health.data.status, 'ok');
  assert.equal(health.data.cppEngine.available, true);
  assert.equal(health.data.pythonEngine.available, true);

  const sports = await api.listSports();
  assert.equal(sports.success, true);
  if (!sports.success) return;
  assert.equal(sports.data.length, 7);

  // Create a Single Elimination tournament -> routes to C++ engine
  const created = await api.createTournament({
    name: 'HTTP E2E Single Elim',
    sport: 'Badminton',
    category: 'Singles',
    status: 'DRAFT',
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
      allowGrandFinalReset: false,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
    },
    participants: [
      { id: 1, name: 'Seed 1', type: 'PLAYER', ranking: 1, rating: 1900, rankingValue: 1 },
      { id: 2, name: 'Seed 2', type: 'PLAYER', ranking: 2, rating: 1800, rankingValue: 2 },
      { id: 3, name: 'Seed 3', type: 'PLAYER', ranking: 3, rating: 1700, rankingValue: 3 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  });
  assert.equal(created.success, true);
  if (!created.success) return;

  const genSe = await api.generateFixtures({ tournament: created.data });
  assert.equal(genSe.success, true);
  if (!genSe.success) return;
  assert.equal(genSe.source, 'fastapi-bridge');
  assert.equal(
    genSe.data.tournament.rules.customRules?.authoritativeEngine,
    'cpp-native',
  );
  assert.equal(genSe.data.rounds.length, 2);

  // Record non-BYE semifinal through C++ engine
  const sf = genSe.data.rounds[0].matches.find((m) => !m.isBye)!;
  const recSe = await api.recordResult({
    tournament: genSe.data.tournament,
    matchId: sf.matchId,
    scoreData: { games: [{ score1: 21, score2: 11 }, { score1: 21, score2: 14 }] },
  });
  assert.equal(recSe.success, true);
  if (!recSe.success) return;
  assert.equal(recSe.data.winnerId, sf.participant1Id);

  // Validate Football score & schedule through Python engine
  const valFootball = await api.validateScore({
    sportName: 'Football',
    participant1Id: 10,
    participant2Id: 20,
    scoreData: { goals1: 2, goals2: 2 },
    allowDraws: true,
  });
  assert.equal(valFootball.success, true);
  if (valFootball.success) {
    assert.equal(valFootball.data.isDraw, true);
  }

  const sched = await api.scheduleMatches({
    tournament: recSe.data.tournament,
    venues: [
      {
        venueId: 1,
        name: 'Arena 1',
        courtNumber: 1,
        dailyStartTime: '09:00:00',
        dailyEndTime: '18:00:00',
        maintenanceWindows: [],
      },
    ],
    rules: {
      matchDurationMinutes: 45,
      changeoverMinutes: 10,
      minRestMinutes: 30,
      tournamentStart: '2026-12-15T09:00:00',
      tournamentEnd: null,
      dailyStartTime: '09:00:00',
      dailyEndTime: '18:00:00',
      maxParallelMatches: 1,
      schedulingStrategy: 'PARALLEL',
      allowUnresolvedScheduling: true,
      allowMultiDay: true,
      maxDays: 5,
    },
  });
  assert.equal(sched.success, true);
  if (sched.success) {
    assert.equal(sched.source, 'fastapi-bridge');
    assert.ok(sched.data.scheduleResult.scheduledMatches.length >= 1);
  }
});
