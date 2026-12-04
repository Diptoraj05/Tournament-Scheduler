import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockPreviewAdapter } from '../src/api/mockAdapter';
import { StandingsTable } from '../src/components/standings/StandingsTable';
import {
  BYE_POLICY_CAPABILITIES,
  SEEDING_CAPABILITIES,
  TIE_BREAK_LABELS,
} from '../src/types/capabilities';
import type { TournamentStatus } from '../src/types/enums';
import type { Participant, PlayerParticipant, Standing, Tournament } from '../src/types/tournament';
import { createEmptyStanding } from '../src/utils/fixturePreview';
import { assignStandingsRanks, recomputeSwissStandings, sortStandingsList } from '../src/utils/standings';

function makeStanding(
  participantId: number,
  overrides: Partial<Standing> = {},
): Standing {
  return {
    ...createEmptyStanding(participantId),
    ...overrides,
  };
}

function makePlayers(count: number): PlayerParticipant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: `Player ${i + 1}`,
    type: 'PLAYER',
    ranking: i + 1,
    rating: 1500 - i * 50,
    rankingValue: i + 1,
  }));
}

test('Standings tie-breakers (HEAD_TO_HEAD, GAME_DIFFERENCE, POINT_DIFFERENCE, TOTAL_POINTS) and tied ranks work accurately', () => {
  const s1 = makeStanding(1, {
    matchesPlayed: 2,
    wins: 1,
    losses: 1,
    points: 3,
    gamesWon: 3,
    gamesLost: 2,
    gameDifference: 1,
    pointsScored: 80,
    pointsConceded: 70,
    pointDifference: 10,
    headToHeadWins: { '2': 1 },
  });
  const s2 = makeStanding(2, {
    matchesPlayed: 2,
    wins: 1,
    losses: 1,
    points: 3,
    gamesWon: 4,
    gamesLost: 2,
    gameDifference: 2,
    pointsScored: 95,
    pointsConceded: 80,
    pointDifference: 15,
    headToHeadWins: {},
  });

  // HEAD_TO_HEAD puts #1 ahead of #2 because #1 beat #2
  const h2h = sortStandingsList([s2, s1], 'HEAD_TO_HEAD');
  assert.deepEqual(
    h2h.map((s) => s.participantId),
    [1, 2],
  );

  // GAME_DIFFERENCE puts #2 (+2) ahead of #1 (+1)
  const gd = sortStandingsList([s1, s2], 'GAME_DIFFERENCE');
  assert.deepEqual(
    gd.map((s) => s.participantId),
    [2, 1],
  );

  // POINT_DIFFERENCE puts #2 (+15) ahead of #1 (+10)
  const pd = sortStandingsList([s1, s2], 'POINT_DIFFERENCE');
  assert.deepEqual(
    pd.map((s) => s.participantId),
    [2, 1],
  );

  // TOTAL_POINTS puts #2 (95) ahead of #1 (80)
  const tp = sortStandingsList([s1, s2], 'TOTAL_POINTS');
  assert.deepEqual(
    tp.map((s) => s.participantId),
    [2, 1],
  );

  // Identical tie-break metrics produce TIED display rank =1, =1, then 3
  const tieA = makeStanding(10, { points: 2, gameDifference: 1, pointDifference: 5 });
  const tieB = makeStanding(11, { points: 2, gameDifference: 1, pointDifference: 5 });
  const third = makeStanding(12, { points: 0, gameDifference: -2, pointDifference: -10 });
  const ranked = assignStandingsRanks([third, tieB, tieA], 'POINT_DIFFERENCE');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[0].isTied, true);
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[1].isTied, true);
  assert.equal(ranked[2].rank, 3);
  assert.equal(ranked[2].isTied, false);
});

test('Swiss standings compute Buchholz and Sonneborn-Berger scores including draws and BYEs', () => {
  const players = makePlayers(3);
  const tournament: Tournament = {
    tournamentId: 99,
    name: 'Swiss Math Test',
    sport: 'Football',
    category: 'Open',
    status: 'ONGOING',
    rules: {
      format: 'SWISS',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 99,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 60,
      matchDurationMinutes: 90,
      tieBreakMethod: 'BUCHHOLZ',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 2,
      allowGrandFinalReset: false,
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
    },
    participants: players,
    rounds: [
      {
        roundId: 1,
        tournamentId: 99,
        roundNumber: 1,
        roundName: 'Round 1',
        bracketType: 'SWISS',
        matches: [
          // Player 3 gets BYE (+3 pts, byeCount=1, matchesPlayed=0)
          {
            matchId: 1,
            roundId: 1,
            matchNumber: 1,
            participant1Id: 3,
            participant2Id: -1,
            sourceMatch1Id: -1,
            sourceMatch2Id: -1,
            winnerId: 3,
            loserId: -1,
            status: 'COMPLETED',
            bracketType: 'SWISS',
            winnerDestinationMatchId: -1,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: true,
            scoreData: {},
          },
          // Player 1 draws Player 2 (1-1 -> each gets 1 pt)
          {
            matchId: 2,
            roundId: 1,
            matchNumber: 2,
            participant1Id: 1,
            participant2Id: 2,
            sourceMatch1Id: -1,
            sourceMatch2Id: -1,
            winnerId: -1,
            loserId: -1,
            status: 'COMPLETED',
            bracketType: 'SWISS',
            winnerDestinationMatchId: -1,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: false,
            scoreData: { p1_score: 1, p2_score: 1, is_draw: true },
          },
        ],
      },
      {
        roundId: 2,
        tournamentId: 99,
        roundNumber: 2,
        roundName: 'Round 2',
        bracketType: 'SWISS',
        matches: [
          // Player 1 beats Player 3 (2-0 -> P1 gets +3 = 4 pts, P3 stays 3 pts)
          {
            matchId: 3,
            roundId: 2,
            matchNumber: 1,
            participant1Id: 1,
            participant2Id: 3,
            sourceMatch1Id: -1,
            sourceMatch2Id: -1,
            winnerId: 1,
            loserId: 3,
            status: 'COMPLETED',
            bracketType: 'SWISS',
            winnerDestinationMatchId: -1,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: false,
            scoreData: { p1_score: 2, p2_score: 0, is_draw: false },
          },
        ],
      },
    ],
    standings: [],
    groups: [],
  };

  const standings = recomputeSwissStandings(tournament);
  const p1 = standings.find((s) => s.participantId === 1)!;
  const p3 = standings.find((s) => s.participantId === 3)!;

  assert.equal(p1.points, 4); // 1 (draw) + 3 (win)
  // P1 played P2 (1 pt) and P3 (3 pts) -> Buchholz = 4
  assert.equal(p1.buchholzScore, 4);
  // P1 defeated P3 (3 pts) + drew P2 (0.5 * 1 = 0.5) -> SB = 3.5
  assert.equal(p1.sonnebornBergerScore, 3.5);
  assert.equal(p3.byeCount, 1);
  assert.equal(p3.matchesPlayed, 1); // BYE does not count as played match

  const html = renderToStaticMarkup(
    <StandingsTable
      standings={standings}
      participantMap={new Map<number, Participant>(players.map((p) => [p.id, p]))}
      tieBreakMethod="BUCHHOLZ"
      showSwissMetrics
    />,
  );
  assert.match(html, /Buchholz/);
  assert.match(html, /SB/);
  assert.match(html, /3\.5/);
});

test('Group standings highlight qualifiers and update after match recording', async () => {
  const adapter = new MockPreviewAdapter();
  const listRes = await adapter.listTournaments();
  assert.equal(listRes.success, true);
  if (!listRes.success) return;

  const groupTourn = listRes.data.find((t) => t.rules.format === 'GROUP_KNOCKOUT')!;
  const playable = groupTourn.groups[0].rounds[0].matches.find((m) => !m.isBye)!;
  const recRes = await adapter.recordResult({
    tournament: groupTourn,
    matchId: playable.matchId,
    scoreData: { goals1: 3, goals2: 1 },
  });
  assert.equal(recRes.success, true);
  if (!recRes.success) return;

  const groupAStandings = recRes.data.tournament.groups[0].standings;
  assert.equal(groupAStandings[0].participantId, playable.participant1Id);
  assert.equal(groupAStandings[0].points, groupTourn.rules.pointsForWin);

  const html = renderToStaticMarkup(
    <StandingsTable
      standings={groupAStandings}
      participantMap={new Map(groupTourn.participants.map((p) => [p.id, p]))}
      tieBreakMethod={groupTourn.rules.tieBreakMethod}
      qualifiersHighlightCount={groupTourn.rules.qualifiersPerGroup}
    />,
  );
  assert.match(html, /QUALIFIES/);
});

test('Tournament settings updates, status transitions, and tie-break re-sorting persist in MockPreviewAdapter', async () => {
  const adapter = new MockPreviewAdapter();
  const listRes = await adapter.listTournaments();
  assert.equal(listRes.success, true);
  if (!listRes.success) return;

  const rr = listRes.data.find((t) => t.rules.format === 'ROUND_ROBIN')!;
  const statuses: TournamentStatus[] = [
    'REGISTRATION_OPEN',
    'REGISTRATION_CLOSED',
    'ONGOING',
    'COMPLETED',
    'CANCELLED',
  ];

  for (const st of statuses) {
    const upd = await adapter.updateTournament({
      ...rr,
      name: `Updated ${st}`,
      status: st,
      rules: {
        ...rr.rules,
        tieBreakMethod: 'TOTAL_POINTS',
        customRules: {
          ...(rr.rules.customRules ?? {}),
          description: 'Updated description',
        },
      },
    });
    assert.equal(upd.success, true);
    if (!upd.success) return;
    assert.equal(upd.data.status, st);
  }

  const after = await adapter.listTournaments();
  assert.equal(after.success, true);
  if (!after.success) return;
  const persisted = after.data.find((t) => t.tournamentId === rr.tournamentId)!;
  assert.equal(persisted.name, 'Updated CANCELLED');
  assert.equal(persisted.rules.tieBreakMethod, 'TOTAL_POINTS');
  assert.equal(persisted.rules.customRules?.description, 'Updated description');

  // Verify unsupported enums stay explicitly marked
  assert.equal(SEEDING_CAPABILITIES.find((s) => s.method === 'MANUAL')?.backendImplemented, false);
  assert.equal(BYE_POLICY_CAPABILITIES.find((b) => b.policy === 'RANDOM')?.backendImplemented, false);
  assert.equal(TIE_BREAK_LABELS.BUCHHOLZ.pythonOnly, true);
});
