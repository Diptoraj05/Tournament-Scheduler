import assert from 'node:assert/strict';
import test from 'node:test';
import { MockPreviewAdapter } from '../src/api/mockAdapter';
import type { PlayerParticipant, TeamParticipant } from '../src/types/tournament';
import {
  computeSingleEliminationByePreview,
  describeFormatByeBehavior,
  generateSeedPositions,
  nextPowerOfTwo,
} from '../src/utils/byePreview';
import { parseParticipantsImport } from '../src/utils/participantImport';
import {
  buildSeededPreview,
  getBackendRankingValue,
  shuffleParticipants,
  sortByBackendRanking,
} from '../src/utils/seeding';

const samplePlayers: PlayerParticipant[] = [
  { id: 10, name: 'Delta', type: 'PLAYER', ranking: 4, rating: 700, rankingValue: 4 },
  { id: 11, name: 'Alpha', type: 'PLAYER', ranking: 1, rating: 1000, rankingValue: 1 },
  { id: 12, name: 'Charlie', type: 'PLAYER', ranking: 3, rating: 800, rankingValue: 3 },
  { id: 13, name: 'Bravo', type: 'PLAYER', ranking: 2, rating: 900, rankingValue: 2 },
  { id: 14, name: 'Echo', type: 'PLAYER', ranking: 5, rating: 600, rankingValue: 5 },
];

const sampleTeam: TeamParticipant = {
  id: 20,
  name: 'Apex Squad',
  type: 'TEAM',
  memberIds: [11, 13],
  rankingValue: 0,
};

test('Player and Team getBackendRankingValue semantics match C++ and Python', () => {
  assert.equal(getBackendRankingValue(samplePlayers[1]), 1);
  assert.equal(getBackendRankingValue(sampleTeam), 0);

  const sorted = sortByBackendRanking([...samplePlayers, sampleTeam]);
  // Team has rankingValue=0 so sorts before Player rank 1
  assert.equal(sorted[0].id, 20);
  assert.deepEqual(
    sorted.slice(1).map((p) => p.id),
    [11, 13, 12, 10, 14],
  );
});

test('Manual, Random, and Hybrid seeding previews behave accurately', () => {
  const manual = buildSeededPreview(samplePlayers, 'MANUAL', {
    manualOrderIds: [14, 12, 10, 13, 11],
  });
  assert.deepEqual(
    manual.map((p) => p.id),
    [14, 12, 10, 13, 11],
  );

  // Deterministic RNG test for shuffle & random preview
  let seed = 0.42;
  const deterministicRng = () => {
    seed = (seed * 9301 + 49297) % 233280;
    return seed / 233280;
  };
  const shuffled = shuffleParticipants(samplePlayers, deterministicRng);
  assert.equal(shuffled.length, samplePlayers.length);
  assert.deepEqual(
    new Set(shuffled.map((p) => p.id)),
    new Set(samplePlayers.map((p) => p.id)),
  );

  const randomPreview = buildSeededPreview(samplePlayers, 'RANDOM', {
    randomOrderIds: shuffled.map((p) => p.id),
  });
  assert.deepEqual(
    randomPreview.map((p) => p.id),
    shuffled.map((p) => p.id),
  );

  // Hybrid protects top 2 by RANKING (11, 13) and reorders tail
  const hybrid = buildSeededPreview(samplePlayers, 'HYBRID', {
    hybridProtectedCount: 2,
    hybridShuffledTailIds: [14, 10, 12],
  });
  assert.deepEqual(
    hybrid.map((p) => p.id),
    [11, 13, 14, 10, 12],
  );
});

test('Single Elimination BYE calculations across multiple participant counts', () => {
  assert.equal(nextPowerOfTwo(2), 2);
  assert.equal(nextPowerOfTwo(3), 4);
  assert.equal(nextPowerOfTwo(5), 8);
  assert.equal(nextPowerOfTwo(8), 8);
  assert.equal(nextPowerOfTwo(10), 16);
  assert.deepEqual(generateSeedPositions(8), [1, 8, 4, 5, 2, 7, 3, 6]);

  // N = 5 -> bracketSize 8, 3 BYEs awarded to Seeds 1, 2, 3
  const ranked5 = sortByBackendRanking(samplePlayers);
  const preview5 = computeSingleEliminationByePreview(ranked5);
  assert.equal(preview5.bracketSize, 8);
  assert.equal(preview5.byeCount, 3);
  assert.equal(preview5.numberOfRounds, 3);
  assert.equal(preview5.round1Matchups.length, 4);

  const byeWinners = preview5.round1Matchups
    .filter((m) => m.isByeMatch)
    .map((m) => m.autoAdvanceWinner?.id);
  // Seed 1 (id 11), Seed 2 (id 13), Seed 3 (id 12) receive BYEs
  assert.deepEqual(new Set(byeWinners), new Set([11, 13, 12]));

  // N = 4 -> bracketSize 4, 0 BYEs
  const preview4 = computeSingleEliminationByePreview(ranked5.slice(0, 4));
  assert.equal(preview4.bracketSize, 4);
  assert.equal(preview4.byeCount, 0);
  assert.equal(preview4.round1Matchups.filter((m) => m.isByeMatch).length, 0);
});

test('Format-specific BYE behavior does not blindly apply Single Elim logic', () => {
  const rrOdd = describeFormatByeBehavior('ROUND_ROBIN', 5);
  assert.equal(rrOdd.usesPowerOfTwoBracket, false);
  assert.match(rrOdd.details, /5 rounds/);

  const swissOdd = describeFormatByeBehavior('SWISS', 7);
  assert.equal(swissOdd.usesPowerOfTwoBracket, false);
  assert.match(swissOdd.details, /lowest-ranked seed/);

  const gk = describeFormatByeBehavior('GROUP_KNOCKOUT', 6, 2, 2);
  assert.equal(gk.usesPowerOfTwoBracket, false);
  assert.match(gk.details, /4 qualifiers/);
});

test('CSV and JSON import validates fields and rejects duplicate IDs', () => {
  const existing = new Set([101, 102]);
  const csv = [
    'id,name,type,ranking,rating,memberIds',
    '101,Duplicate Existing,PLAYER,1,900,',
    '201,New Player,PLAYER,1,1500,',
    '201,Duplicate In Batch,PLAYER,2,1400,',
    '202,New Team,TEAM,,,201;102',
    'bad,Missing ID,PLAYER,1,100,',
  ].join('\n');

  const csvResult = parseParticipantsImport(csv, existing);
  assert.equal(csvResult.formatDetected, 'csv');
  assert.equal(csvResult.valid.length, 2);
  assert.equal(csvResult.errors.length, 3);
  assert.equal(csvResult.valid[0].id, 201);
  assert.equal(csvResult.valid[1].id, 202);
  assert.equal(csvResult.valid[1].type, 'TEAM');
  if (csvResult.valid[1].type === 'TEAM') {
    assert.deepEqual(csvResult.valid[1].memberIds, [201, 102]);
    assert.equal(csvResult.valid[1].rankingValue, 0);
  }

  const jsonPayload = JSON.stringify([
    { id: 301, name: 'Json Player', type: 'PLAYER', ranking: 2, rating: 1200 },
    { id: 102, name: 'Dup Player', type: 'PLAYER', ranking: 3, rating: 1100 },
  ]);
  const jsonResult = parseParticipantsImport(jsonPayload, existing);
  assert.equal(jsonResult.formatDetected, 'json');
  assert.equal(jsonResult.valid.length, 1);
  assert.equal(jsonResult.errors.length, 1);
});

test('MockPreviewAdapter persists participant CRUD and seeding updates across reads', async () => {
  const adapter = new MockPreviewAdapter();
  const initialList = await adapter.listTournaments();
  assert.equal(initialList.success, true);
  if (!initialList.success) return;

  const target = initialList.data[0];
  const updatedParticipants = [
    ...target.participants,
    sampleTeam,
  ];
  const updateRes = await adapter.updateTournament({
    ...target,
    participants: updatedParticipants,
    rules: {
      ...target.rules,
      seedingMethod: 'MANUAL',
      customRules: {
        ...(target.rules.customRules ?? {}),
        manualSeedOrder: [20, 101, 102, 103, 104],
      },
    },
  });
  assert.equal(updateRes.success, true);

  const reread = await adapter.listTournaments();
  assert.equal(reread.success, true);
  if (!reread.success) return;

  const persisted = reread.data.find((t) => t.tournamentId === target.tournamentId);
  assert.ok(persisted);
  assert.equal(persisted.participants.length, target.participants.length + 1);
  assert.equal(persisted.rules.seedingMethod, 'MANUAL');
  assert.deepEqual(persisted.rules.customRules?.manualSeedOrder, [20, 101, 102, 103, 104]);
});
