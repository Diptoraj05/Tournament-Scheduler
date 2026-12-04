import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { MockPreviewAdapter } from '../src/api/mockAdapter';
import { DoubleEliminationView } from '../src/components/brackets/DoubleEliminationView';
import { KnockoutBracketView } from '../src/components/brackets/KnockoutBracketView';
import { MatchCard } from '../src/components/brackets/MatchCard';
import { RoundListFixturesView } from '../src/components/brackets/RoundListFixturesView';
import type { Participant, PlayerParticipant } from '../src/types/tournament';
import {
  buildPreviewDoubleEliminationRounds,
  buildPreviewGroupKnockout,
  buildPreviewRoundRobinRounds,
  buildPreviewSingleEliminationRounds,
  buildPreviewSwissRound1,
  generatePreviewTournamentFixtures,
  isGroupStageComplete,
  isMatchBye,
} from '../src/utils/fixturePreview';

function makePlayers(count: number): PlayerParticipant[] {
  return Array.from({ length: count }, (_, i) => ({
    id: 100 + i + 1,
    name: `Player ${i + 1}`,
    type: 'PLAYER',
    ranking: i + 1,
    rating: 1500 - i * 50,
    rankingValue: i + 1,
  }));
}

function makeParticipantMap(list: Participant[]): Map<number, Participant> {
  return new Map(list.map((p) => [p.id, p]));
}

test('SINGLE_ELIMINATION preview preserves dependencies, BYEs, and renders KnockoutBracketView', () => {
  const players = makePlayers(5);
  const rounds = buildPreviewSingleEliminationRounds(players, 1);
  assert.equal(rounds.length, 3);
  assert.equal(rounds[0].matches.length, 4);
  assert.equal(rounds[2].roundName, 'Final');

  // 3 BYEs in Round 1 for 5 players
  const byeMatches = rounds[0].matches.filter((m) => isMatchBye(m));
  assert.equal(byeMatches.length, 3);
  assert.ok(rounds[1].matches[0].sourceMatch1Id !== -1);
  assert.ok(rounds[0].matches[0].winnerDestinationMatchId !== -1);

  const html = renderToStaticMarkup(
    <KnockoutBracketView
      rounds={rounds}
      participantMap={makeParticipantMap(players)}
      title="Single Elimination Bracket"
    />,
  );
  assert.match(html, /Single Elimination Bracket/);
  assert.match(html, /BYE/);
  assert.match(html, /Player 1/);
  assert.match(html, /Final/);
});

test('DOUBLE_ELIMINATION builds WB, LB, Grand Final, Reset Final and renders all bracketTypes', () => {
  const players = makePlayers(4);
  const rounds = buildPreviewDoubleEliminationRounds({
    tournamentId: 10,
    name: 'DE Test',
    sport: 'Tennis',
    category: 'Singles',
    status: 'ONGOING',
    rules: {
      format: 'DOUBLE_ELIMINATION',
      matchFormat: 'BEST_OF_3',
      pointsPerGame: 6,
      winBy: 2,
      maximumPoints: 7,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 60,
      matchDurationMinutes: 120,
      tieBreakMethod: 'GAME_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: true,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
    },
    participants: players,
    rounds: [],
    standings: [],
    groups: [],
  });

  const types = new Set(rounds.map((r) => r.bracketType));
  assert.ok(types.has('WINNERS_BRACKET'));
  assert.ok(types.has('LOSERS_BRACKET'));
  assert.ok(types.has('GRAND_FINAL'));
  assert.ok(types.has('RESET_FINAL'));

  // Verify loserDestinationMatchId wiring on WB matches
  const wbR1Match = rounds[0].matches[0];
  assert.ok(wbR1Match.loserDestinationMatchId !== -1);
  assert.ok(wbR1Match.winnerDestinationMatchId !== -1);

  const html = renderToStaticMarkup(
    <DoubleEliminationView
      rounds={rounds}
      participantMap={makeParticipantMap(players)}
      allowGrandFinalReset
    />,
  );
  assert.match(html, /WINNERS_BRACKET/);
  assert.match(html, /LOSERS_BRACKET/);
  assert.match(html, /GRAND_FINAL/);
  assert.match(html, /RESET_FINAL/);
});

test('ROUND_ROBIN handles odd participants with BYE and renders RoundListFixturesView', () => {
  const players = makePlayers(5);
  const rounds = buildPreviewRoundRobinRounds(players, 5);
  assert.equal(rounds.length, 5);
  assert.equal(rounds[0].matches.filter((m) => isMatchBye(m)).length, 1);

  const html = renderToStaticMarkup(
    <RoundListFixturesView
      format="ROUND_ROBIN"
      rounds={rounds}
      participantMap={makeParticipantMap(players)}
    />,
  );
  assert.match(html, /Round 1/);
  assert.match(html, /HOME/);
  assert.match(html, /AWAY/);
  assert.match(html, /BYE/);
});

test('SWISS generates Round 1 with lowest-seed BYE, pairing warnings, and disabled Next Round', () => {
  const players = makePlayers(5);
  const rounds = buildPreviewSwissRound1({
    tournamentId: 4,
    name: 'Swiss Test',
    sport: 'Basketball',
    category: 'Open',
    status: 'ONGOING',
    rules: {
      format: 'SWISS',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 200,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 120,
      matchDurationMinutes: 80,
      tieBreakMethod: 'BUCHHOLZ',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 3,
      allowGrandFinalReset: false,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
    },
    participants: players,
    rounds: [],
    standings: [],
    groups: [],
  });

  assert.equal(rounds.length, 1);
  // Lowest ranked seed (Player 5, id 105) receives Round 1 BYE
  const bye = rounds[0].matches.find((m) => isMatchBye(m));
  assert.ok(bye);
  assert.equal(bye.winnerId, 105);

  const html = renderToStaticMarkup(
    <RoundListFixturesView
      format="SWISS"
      rounds={rounds}
      participantMap={makeParticipantMap(players)}
      pairingWarnings={['Round 3: Rematch minimized']}
      swissConfiguredRounds={3}
      canCallBackendNextRound={false}
    />,
  );
  assert.match(html, /Current Swiss Round: 1 \/ 3/);
  assert.match(html, /Swiss Pairing Warnings/);
  assert.match(html, /Generate Next Round/);
  assert.match(html, /disabled/);
});

test('GROUP_KNOCKOUT snake-distributes groups, builds Round Robin per group, and tracks completion', () => {
  const players = makePlayers(6);
  const { groups, error } = buildPreviewGroupKnockout({
    tournamentId: 2,
    name: 'Group Cup',
    sport: 'Football',
    category: 'Open',
    status: 'ONGOING',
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
    participants: players,
    rounds: [],
    standings: [],
    groups: [],
  });

  assert.equal(error, undefined);
  assert.equal(groups.length, 2);
  // Snake distribution for 6 seeded into 2 groups:
  // A: [1, 4, 5], B: [2, 3, 6]
  assert.deepEqual(
    groups[0].participants.map((p) => p.id),
    [101, 104, 105],
  );
  assert.deepEqual(
    groups[1].participants.map((p) => p.id),
    [102, 103, 106],
  );
  assert.equal(groups[0].rounds.length, 3);
  assert.equal(groups[0].standings.length, 3);
  const htmlGroup = renderToStaticMarkup(
    <RoundListFixturesView
      format="GROUP_STAGE"
      rounds={groups[0].rounds}
      participantMap={makeParticipantMap(players)}
    />,
  );
  assert.match(htmlGroup, /Group A - Round 1/);
  assert.match(htmlGroup, /BYE/);

  assert.equal(
    isGroupStageComplete({
      tournamentId: 2,
      name: 'Group Cup',
      sport: 'Football',
      category: 'Open',
      status: 'ONGOING',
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
      participants: players,
      rounds: [],
      standings: [],
      groups,
    }),
    false,
  );
});

test('MockPreviewAdapter lists all 5 formats, generates preview fixtures without inventing scores, and retains participant data', async () => {
  const adapter = new MockPreviewAdapter();
  const res = await adapter.listTournaments();
  assert.equal(res.success, true);
  if (!res.success) return;

  const formats = new Set(res.data.map((t) => t.rules.format));
  assert.deepEqual(
    formats,
    new Set(['SINGLE_ELIMINATION', 'GROUP_KNOCKOUT', 'DOUBLE_ELIMINATION', 'SWISS', 'ROUND_ROBIN']),
  );

  // Generate Double Elimination preview fixtures for #3
  const deTournament = res.data.find((t) => t.rules.format === 'DOUBLE_ELIMINATION')!;
  const genRes = await adapter.generateFixtures({ tournament: deTournament });
  assert.equal(genRes.success, true);
  if (!genRes.success) return;
  assert.equal(genRes.source, 'mock-preview');
  assert.equal(genRes.data.tournament.rules.customRules?.fixtureOrigin, 'mock-preview');
  assert.equal(genRes.data.tournament.participants.length, deTournament.participants.length);
  // Ensure no non-BYE match has an invented winner
  const nonByeWinners = genRes.data.rounds
    .flatMap((r) => r.matches)
    .filter((m) => !isMatchBye(m) && m.winnerId !== -1);
  assert.equal(nonByeWinners.length, 0);

  // MatchCard renders cleanly inside MemoryRouter context
  const matchHtml = renderToStaticMarkup(
    <MemoryRouter>
      <MatchCard
        match={genRes.data.rounds[0].matches[0]}
        participantMap={makeParticipantMap(deTournament.participants)}
      />
    </MemoryRouter>,
  );
  assert.match(matchHtml, /M1/);
  // Also confirm generatePreviewTournamentFixtures rejects <2 participants cleanly
  const tooFew = generatePreviewTournamentFixtures({
    ...deTournament,
    participants: deTournament.participants.slice(0, 1),
  });
  assert.ok(tooFew.error);
});
