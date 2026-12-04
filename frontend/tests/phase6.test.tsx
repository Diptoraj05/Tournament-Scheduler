import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MockPreviewAdapter } from '../src/api/mockAdapter';
import { SportScoreForm, createInitialScoreData } from '../src/components/results/SportScoreForm';
import type { SportName } from '../src/types/sports';
import { computeAllowDrawsForMatch, validateSportScore } from '../src/utils/sportScoring';

const ALL_SPORTS: SportName[] = [
  'Badminton',
  'Football',
  'Cricket',
  'Tennis',
  'Table Tennis',
  'Basketball',
  'Hockey',
];

test('All 7 sport-specific score forms render cleanly with SportScoreForm', () => {
  for (const sport of ALL_SPORTS) {
    const html = renderToStaticMarkup(
      <SportScoreForm
        matchId={1}
        sportName={sport}
        p1Id={101}
        p2Id={102}
        p1Name="Alpha"
        p2Name="Bravo"
        allowDraws={sport === 'Football' || sport === 'Cricket' || sport === 'Hockey'}
        onValidate={async () => ({ ok: false })}
        onSubmit={async () => ({ ok: false })}
      />,
    );
    assert.match(html, /Validate Score/);
    assert.match(html, /Record Result/);
    assert.ok(createInitialScoreData(sport));
  }
});

test('Badminton validator enforces 21/win-by-2/30-cap and Best of 3', () => {
  const valid = validateSportScore(
    'Badminton',
    101,
    102,
    {
      games: [
        { score1: 21, score2: 18 },
        { score1: 29, score2: 30 },
        { score1: 22, score2: 20 },
      ],
    },
    false,
  );
  assert.equal(valid.isValid, true);
  assert.equal(valid.winnerId, 101);
  assert.equal(valid.loserId, 102);

  // Unfinished game (21-20 without win-by-2)
  const unfinished = validateSportScore(
    'Badminton',
    101,
    102,
    {
      games: [
        { score1: 21, score2: 20 },
        { score1: 21, score2: 15 },
      ],
    },
    false,
  );
  assert.equal(unfinished.isValid, false);

  // Extra game after 2-0 win
  const extraGame = validateSportScore(
    'Badminton',
    101,
    102,
    {
      games: [
        { score1: 21, score2: 10 },
        { score1: 21, score2: 12 },
        { score1: 21, score2: 15 },
      ],
    },
    false,
  );
  assert.equal(extraGame.isValid, false);
});

test('Football & Hockey validators enforce draw rules by format and extra-time/penalties', () => {
  const fbDrawOk = validateSportScore('Football', 1, 2, { goals1: 1, goals2: 1 }, true);
  assert.equal(fbDrawOk.isValid, true);
  assert.equal(fbDrawOk.isDraw, true);
  assert.equal(fbDrawOk.winnerId, -1);

  const fbDrawDenied = validateSportScore('Football', 1, 2, { goals1: 1, goals2: 1 }, false);
  assert.equal(fbDrawDenied.isValid, false);

  const fbPens = validateSportScore(
    'Football',
    1,
    2,
    { goals1: 1, goals2: 1, extra_time: { goals1: 1, goals2: 1 }, penalties: { goals1: 4, goals2: 5 } },
    false,
  );
  assert.equal(fbPens.isValid, true);
  assert.equal(fbPens.winnerId, 2);

  const hockeyShootout = validateSportScore(
    'Hockey',
    1,
    2,
    { periods: [[1, 0], [0, 1], [1, 1], [0, 0]], goals1: 2, goals2: 2, shootout: { goals1: 3, goals2: 2 } },
    false,
  );
  assert.equal(hockeyShootout.isValid, true);
  assert.equal(hockeyShootout.winnerId, 1);
});

test('Cricket, Tennis, Table Tennis, and Basketball validators enforce sport rules', () => {
  // Cricket >10 wickets rejected; Super Over breaks tie
  const badWickets = validateSportScore(
    'Cricket',
    1,
    2,
    {
      innings1: { runs: 150, wickets: 11, overs: 20 },
      innings2: { runs: 140, wickets: 8, overs: 20 },
    },
    true,
  );
  assert.equal(badWickets.isValid, false);

  const superOver = validateSportScore(
    'Cricket',
    1,
    2,
    {
      innings1: { runs: 160, wickets: 7, overs: 20 },
      innings2: { runs: 160, wickets: 9, overs: 20 },
      super_over: { runs1: 14, runs2: 18 },
    },
    false,
  );
  assert.equal(superOver.isValid, true);
  assert.equal(superOver.winnerId, 2);

  // Tennis 7-6 tiebreak valid; 6-5 invalid
  const tennisValid = validateSportScore(
    'Tennis',
    1,
    2,
    { sets: [{ g1: 7, g2: 6 }, { g1: 6, g2: 4 }] },
    false,
  );
  assert.equal(tennisValid.isValid, true);
  assert.equal(tennisValid.winnerId, 1);

  const tennisInvalid = validateSportScore(
    'Tennis',
    1,
    2,
    { sets: [{ g1: 6, g2: 5 }, { g1: 6, g2: 4 }] },
    false,
  );
  assert.equal(tennisInvalid.isValid, false);

  // Table Tennis uncapped deuce 14-12 valid in Best of 5
  const ttValid = validateSportScore(
    'Table Tennis',
    1,
    2,
    { games: [{ s1: 14, s2: 12 }, { s1: 9, s2: 11 }, { s1: 11, s2: 7 }, { s1: 11, s2: 8 }] },
    false,
  );
  assert.equal(ttValid.isValid, true);
  assert.equal(ttValid.winnerId, 1);

  // Basketball rejects tie even when allowDraws=true
  const bballTie = validateSportScore(
    'Basketball',
    1,
    2,
    { quarters: [[20, 20], [20, 20], [20, 20], [20, 20]], points1: 80, points2: 80 },
    true,
  );
  assert.equal(bballTie.isValid, false);
});

test('MockPreviewAdapter enforces BYE & duplicate protection and persists results to brackets/standings', async () => {
  const adapter = new MockPreviewAdapter();
  const listRes = await adapter.listTournaments();
  assert.equal(listRes.success, true);
  if (!listRes.success) return;

  // 1. Single Elimination #1: Match 1 is COMPLETED (duplicate blocked); Match 2 (102 vs 103) is ready
  const t1 = listRes.data.find((t) => t.tournamentId === 1)!;
  assert.equal(computeAllowDrawsForMatch(t1, 2), false);

  const dupRes = await adapter.recordResult({
    tournament: t1,
    matchId: 1,
    scoreData: { games: [{ score1: 21, score2: 10 }, { score1: 21, score2: 10 }] },
  });
  assert.equal(dupRes.success, false);
  if (!dupRes.success) {
    assert.match(dupRes.error, /already COMPLETED/i);
  }

  // Record Match 2 (102 vs 103) -> 103 wins 2-1 -> propagates to Final (Match 3 participant2Id=103)
  const recT1 = await adapter.recordResult({
    tournament: t1,
    matchId: 2,
    scoreData: {
      games: [
        { score1: 17, score2: 21 },
        { score1: 21, score2: 19 },
        { score1: 18, score2: 21 },
      ],
    },
  });
  assert.equal(recT1.success, true);
  if (!recT1.success) return;
  assert.equal(recT1.data.winnerId, 103);
  const finalMatch = recT1.data.tournament.rounds[1].matches[0];
  assert.equal(finalMatch.participant2Id, 103);

  // 2. Group+Knockout #2: BYE match in Group A (matchId 1) must be blocked; draw in Group match allowed
  const t2 = listRes.data.find((t) => t.tournamentId === 2)!;
  const byeMatch = t2.groups[0].rounds[0].matches.find((m) => m.isBye);
  assert.ok(byeMatch);
  const byeAttempt = await adapter.recordResult({
    tournament: t2,
    matchId: byeMatch.matchId,
    scoreData: { goals1: 1, goals2: 0 },
  });
  assert.equal(byeAttempt.success, false);
  if (!byeAttempt.success) {
    assert.match(byeAttempt.error, /BYE/i);
  }

  const playableGroupMatch = t2.groups[0].rounds[0].matches.find((m) => !m.isBye)!;
  assert.equal(computeAllowDrawsForMatch(t2, playableGroupMatch.matchId), true);
  const drawGroupRes = await adapter.recordResult({
    tournament: t2,
    matchId: playableGroupMatch.matchId,
    scoreData: { goals1: 2, goals2: 2 },
  });
  assert.equal(drawGroupRes.success, true);
  if (!drawGroupRes.success) return;
  assert.equal(drawGroupRes.data.isDraw, true);

  // Verify persisted state reflects both updates when re-listing
  const afterList = await adapter.listTournaments();
  assert.equal(afterList.success, true);
  if (!afterList.success) return;
  const persistedT1 = afterList.data.find((t) => t.tournamentId === 1)!;
  assert.equal(persistedT1.rounds[1].matches[0].participant2Id, 103);
  const persistedT2 = afterList.data.find((t) => t.tournamentId === 2)!;
  const groupStandingWithDraw = persistedT2.groups[0].standings.find((s) => s.draws === 1);
  assert.ok(groupStandingWithDraw);
  assert.equal(groupStandingWithDraw.points, persistedT2.rules.pointsForDraw);
});
