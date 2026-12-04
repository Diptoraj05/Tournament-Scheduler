import type { BracketType } from '../types/enums';
import type { Group, Match, Participant, Round, Standing, Tournament } from '../types/tournament';
import { generateSeedPositions, nextPowerOfTwo } from './byePreview';
import { sortByBackendRanking } from './seeding';

export function createEmptyStanding(participantId: number): Standing {
  return {
    participantId,
    matchesPlayed: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    points: 0,
    gamesWon: 0,
    gamesLost: 0,
    pointsScored: 0,
    pointsConceded: 0,
    gameDifference: 0,
    pointDifference: 0,
    headToHeadWins: {},
    opponentsPlayed: [],
    byeCount: 0,
    buchholzScore: 0,
    sonnebornBergerScore: 0,
  };
}

export function isMatchBye(match: Match): boolean {
  if (match.isBye) return true;
  const onlyP1 = match.participant1Id !== -1 && match.participant2Id === -1;
  const onlyP2 = match.participant1Id === -1 && match.participant2Id !== -1;
  return (onlyP1 || onlyP2) && match.status === 'COMPLETED' && match.winnerId !== -1;
}

export function getEffectiveBracketType(round: Round): BracketType {
  if (round.bracketType && round.bracketType !== 'MAIN') {
    return round.bracketType;
  }
  const lower = round.roundName.toLowerCase();
  if (lower.includes('winners')) return 'WINNERS_BRACKET';
  if (lower.includes('losers')) return 'LOSERS_BRACKET';
  if (lower.includes('grand final reset')) return 'RESET_FINAL';
  if (lower.includes('grand final')) return 'GRAND_FINAL';
  if (lower.includes('group')) return 'GROUP_STAGE';
  return round.bracketType || 'MAIN';
}

export function formatScoreSummary(scoreData: Record<string, unknown>): string | null {
  if (!scoreData || Object.keys(scoreData).length === 0) return null;
  if (typeof scoreData.score_summary === 'string' && scoreData.score_summary.trim()) {
    return scoreData.score_summary;
  }
  if (Array.isArray(scoreData.games)) {
    const parts = scoreData.games
      .map((g) => {
        if (typeof g === 'object' && g !== null) {
          const obj = g as Record<string, unknown>;
          const s1 = obj.score1 ?? obj.s1;
          const s2 = obj.score2 ?? obj.s2;
          if (s1 !== undefined && s2 !== undefined) return `${s1}-${s2}`;
        }
        return null;
      })
      .filter((x): x is string => x !== null);
    if (parts.length > 0) return parts.join(', ');
  }
  if (scoreData.goals1 !== undefined && scoreData.goals2 !== undefined) {
    return `${scoreData.goals1} - ${scoreData.goals2}`;
  }
  if (scoreData.points1 !== undefined && scoreData.points2 !== undefined) {
    return `${scoreData.points1} - ${scoreData.points2}`;
  }
  if (scoreData.p1_score !== undefined && scoreData.p2_score !== undefined) {
    return `${scoreData.p1_score} - ${scoreData.p2_score}`;
  }
  return null;
}

function makeMatch(
  matchId: number,
  roundId: number,
  matchNumber: number,
  bracketType: BracketType,
): Match {
  return {
    matchId,
    roundId,
    matchNumber,
    participant1Id: -1,
    participant2Id: -1,
    sourceMatch1Id: -1,
    sourceMatch2Id: -1,
    winnerId: -1,
    loserId: -1,
    status: 'PENDING',
    bracketType,
    winnerDestinationMatchId: -1,
    loserDestinationMatchId: -1,
    loserDestinationSlot: 1,
    isBye: false,
    scoreData: {},
  };
}

function propagateWinnerInRounds(rounds: Round[], completedMatchId: number, winnerId: number): void {
  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.sourceMatch1Id === completedMatchId) {
        m.participant1Id = winnerId;
      }
      if (m.sourceMatch2Id === completedMatchId) {
        m.participant2Id = winnerId;
      }
    }
  }
}

export function buildPreviewSingleEliminationRounds(
  seededParticipants: Participant[],
  tournamentId: number,
  startingRoundId = 1,
  startingMatchId = 1,
  roundNamePrefix = '',
): Round[] {
  const count = seededParticipants.length;
  if (count < 2) return [];

  const bracketSize = nextPowerOfTwo(count);
  const seedPositions = generateSeedPositions(bracketSize);
  const bracketSlots: Array<Participant | null> = seedPositions.map((seed) =>
    seed <= count ? seededParticipants[seed - 1] : null,
  );

  let numberOfRounds = 0;
  let temp = bracketSize;
  while (temp > 1) {
    temp /= 2;
    numberOfRounds++;
  }

  const rounds: Round[] = [];
  let nextMatchId = startingMatchId;

  const firstRoundName =
    roundNamePrefix && numberOfRounds === 1
      ? `${roundNamePrefix}Final`
      : `${roundNamePrefix}Round 1`;

  const firstRound: Round = {
    roundId: startingRoundId,
    tournamentId,
    roundNumber: 1,
    roundName: firstRoundName,
    bracketType: 'MAIN',
    matches: [],
  };

  for (let i = 0; i < bracketSize; i += 2) {
    const match = makeMatch(nextMatchId++, firstRound.roundId, i / 2 + 1, 'MAIN');
    const p1 = bracketSlots[i];
    const p2 = bracketSlots[i + 1];

    if (p1) match.participant1Id = p1.id;
    if (p2) match.participant2Id = p2.id;

    if (p1 && !p2) {
      match.winnerId = p1.id;
      match.status = 'COMPLETED';
      match.isBye = true;
    } else if (!p1 && p2) {
      match.winnerId = p2.id;
      match.status = 'COMPLETED';
      match.isBye = true;
    }

    firstRound.matches.push(match);
  }
  rounds.push(firstRound);

  let matchesInPrev = bracketSize / 2;
  for (let roundNum = 2; roundNum <= numberOfRounds; roundNum++) {
    const roundName =
      roundNum === numberOfRounds
        ? `${roundNamePrefix}Final`
        : `${roundNamePrefix}Round ${roundNum}`;

    const round: Round = {
      roundId: startingRoundId + roundNum - 1,
      tournamentId,
      roundNumber: roundNum,
      roundName,
      bracketType: 'MAIN',
      matches: [],
    };

    const matchesInCurr = matchesInPrev / 2;
    const firstPrevMatch = nextMatchId - matchesInPrev;

    for (let i = 0; i < matchesInCurr; i++) {
      const match = makeMatch(nextMatchId++, round.roundId, i + 1, 'MAIN');
      const src1Id = firstPrevMatch + i * 2;
      const src2Id = firstPrevMatch + i * 2 + 1;
      match.sourceMatch1Id = src1Id;
      match.sourceMatch2Id = src2Id;

      const prevRound = rounds[rounds.length - 1];
      const src1 = prevRound.matches.find((m) => m.matchId === src1Id);
      const src2 = prevRound.matches.find((m) => m.matchId === src2Id);
      if (src1) src1.winnerDestinationMatchId = match.matchId;
      if (src2) src2.winnerDestinationMatchId = match.matchId;

      round.matches.push(match);
    }

    rounds.push(round);
    matchesInPrev = matchesInCurr;
  }

  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.status === 'COMPLETED' && m.winnerId !== -1) {
        propagateWinnerInRounds(rounds, m.matchId, m.winnerId);
      }
    }
  }

  return rounds;
}

export function buildPreviewRoundRobinRounds(
  inputParticipants: Participant[],
  tournamentId: number,
  startingRoundId = 1,
  startingMatchId = 1,
  roundNamePrefix = 'Round ',
  bracketType: BracketType = 'ROUND_ROBIN',
): Round[] {
  const list: Array<Participant | null> = [...inputParticipants];
  if (list.length < 2) return [];
  if (list.length % 2 !== 0) {
    list.push(null);
  }

  const count = list.length;
  const numRounds = count - 1;
  const matchesPerRound = count / 2;
  let nextMatchId = startingMatchId;
  const rounds: Round[] = [];

  for (let roundNum = 1; roundNum <= numRounds; roundNum++) {
    const round: Round = {
      roundId: startingRoundId + roundNum - 1,
      tournamentId,
      roundNumber: roundNum,
      roundName: `${roundNamePrefix}${roundNum}`,
      bracketType,
      matches: [],
    };

    for (let i = 0; i < matchesPerRound; i++) {
      const p1 = list[i];
      const p2 = list[count - 1 - i];
      const match = makeMatch(nextMatchId++, round.roundId, i + 1, bracketType);
      match.participant1Id = p1 ? p1.id : -1;
      match.participant2Id = p2 ? p2.id : -1;

      if (!p1 && p2) {
        match.winnerId = p2.id;
        match.status = 'COMPLETED';
        match.isBye = true;
      } else if (p1 && !p2) {
        match.winnerId = p1.id;
        match.status = 'COMPLETED';
        match.isBye = true;
      }

      round.matches.push(match);
    }

    rounds.push(round);
    const last = list.pop()!;
    list.splice(1, 0, last);
  }

  return rounds;
}

export function buildPreviewDoubleEliminationRounds(
  tournament: Tournament,
): Round[] {
  const participants = sortByBackendRanking(tournament.participants);
  const n = participants.length;
  if (n < 2) return [];

  const bracketSize = nextPowerOfTwo(n);
  let w = 0;
  let temp = bracketSize;
  while (temp > 1) {
    temp /= 2;
    w++;
  }

  const seedPositions = generateSeedPositions(bracketSize);
  const bracketSlots: Array<Participant | null> = seedPositions.map((seed) =>
    seed <= n ? participants[seed - 1] : null,
  );

  const rounds: Round[] = [];
  const wbRounds: Round[] = [];
  let nextMatchId = 1;
  const tournamentId = tournament.tournamentId;

  // WB Round 1
  const wbR1: Round = {
    roundId: 1,
    tournamentId,
    roundNumber: 1,
    roundName: 'Winners Round 1',
    bracketType: 'WINNERS_BRACKET',
    matches: [],
  };

  for (let i = 0; i < bracketSize; i += 2) {
    const m = makeMatch(nextMatchId++, 1, i / 2 + 1, 'WINNERS_BRACKET');
    const p1 = bracketSlots[i];
    const p2 = bracketSlots[i + 1];
    m.participant1Id = p1 ? p1.id : -1;
    m.participant2Id = p2 ? p2.id : -1;

    if (m.participant1Id !== -1 && m.participant2Id === -1) {
      m.winnerId = m.participant1Id;
      m.status = 'COMPLETED';
      m.isBye = true;
    } else if (m.participant1Id === -1 && m.participant2Id !== -1) {
      m.winnerId = m.participant2Id;
      m.status = 'COMPLETED';
      m.isBye = true;
    } else if (m.participant1Id === -1 && m.participant2Id === -1) {
      m.status = 'COMPLETED';
      m.isBye = true;
    }

    wbR1.matches.push(m);
  }
  wbRounds.push(wbR1);

  let matchesInPrevWb = bracketSize / 2;
  for (let rNum = 2; rNum <= w; rNum++) {
    const matchesInCurr = matchesInPrevWb / 2;
    const wbRound: Round = {
      roundId: rNum,
      tournamentId,
      roundNumber: rNum,
      roundName: rNum === w ? 'Winners Final' : `Winners Round ${rNum}`,
      bracketType: 'WINNERS_BRACKET',
      matches: [],
    };
    const prevMatches = wbRounds[wbRounds.length - 1].matches;
    for (let mIdx = 0; mIdx < matchesInCurr; mIdx++) {
      const m1 = prevMatches[mIdx * 2];
      const m2 = prevMatches[mIdx * 2 + 1];
      const m = makeMatch(nextMatchId++, rNum, mIdx + 1, 'WINNERS_BRACKET');
      m.sourceMatch1Id = m1.matchId;
      m.sourceMatch2Id = m2.matchId;
      m1.winnerDestinationMatchId = m.matchId;
      m2.winnerDestinationMatchId = m.matchId;
      wbRound.matches.push(m);
    }
    wbRounds.push(wbRound);
    matchesInPrevWb = matchesInCurr;
  }
  rounds.push(...wbRounds);

  // Losers Bracket (2 * (w - 1) rounds)
  const lbRounds: Round[] = [];
  const totalLbRounds = 2 * (w - 1);
  let currRoundId = w + 1;

  for (let lbNum = 1; lbNum <= totalLbRounds; lbNum++) {
    const lbRound: Round = {
      roundId: currRoundId,
      tournamentId,
      roundNumber: currRoundId,
      roundName: lbNum === totalLbRounds ? 'Losers Final' : `Losers Round ${lbNum}`,
      bracketType: 'LOSERS_BRACKET',
      matches: [],
    };
    const kLevel = Math.floor((lbNum + 1) / 2);
    const matchCount = bracketSize / Math.pow(2, kLevel + 1);

    if (lbNum === 1) {
      const wbR1Matches = wbRounds[0].matches;
      for (let mIdx = 0; mIdx < matchCount; mIdx++) {
        const wb1 = wbR1Matches[mIdx * 2];
        const wb2 = wbR1Matches[mIdx * 2 + 1];
        const m = makeMatch(nextMatchId++, currRoundId, mIdx + 1, 'LOSERS_BRACKET');
        wb1.loserDestinationMatchId = m.matchId;
        wb1.loserDestinationSlot = 1;
        wb2.loserDestinationMatchId = m.matchId;
        wb2.loserDestinationSlot = 2;
        lbRound.matches.push(m);
      }
    } else if (lbNum % 2 === 1) {
      const prevLb = lbRounds[lbRounds.length - 1].matches;
      for (let mIdx = 0; mIdx < matchCount; mIdx++) {
        const lm1 = prevLb[mIdx * 2];
        const lm2 = prevLb[mIdx * 2 + 1];
        const m = makeMatch(nextMatchId++, currRoundId, mIdx + 1, 'LOSERS_BRACKET');
        m.sourceMatch1Id = lm1.matchId;
        m.sourceMatch2Id = lm2.matchId;
        lm1.winnerDestinationMatchId = m.matchId;
        lm2.winnerDestinationMatchId = m.matchId;
        lbRound.matches.push(m);
      }
    } else {
      const wbDropIdx = lbNum / 2;
      const wbDropMatches = wbRounds[wbDropIdx].matches;
      const prevLb = lbRounds[lbRounds.length - 1].matches;
      for (let mIdx = 0; mIdx < matchCount; mIdx++) {
        const lbPrev = prevLb[mIdx];
        const wbDrop = wbDropMatches[matchCount - 1 - mIdx];
        const m = makeMatch(nextMatchId++, currRoundId, mIdx + 1, 'LOSERS_BRACKET');
        m.sourceMatch1Id = lbPrev.matchId;
        lbPrev.winnerDestinationMatchId = m.matchId;
        wbDrop.loserDestinationMatchId = m.matchId;
        wbDrop.loserDestinationSlot = 2;
        lbRound.matches.push(m);
      }
    }

    lbRounds.push(lbRound);
    currRoundId++;
  }
  rounds.push(...lbRounds);

  // Grand Final & optional Reset Final
  if (wbRounds.length > 0 && lbRounds.length > 0) {
    const wbFinal = wbRounds[wbRounds.length - 1].matches[0];
    const lbFinal = lbRounds[lbRounds.length - 1].matches[0];
    const gfRound: Round = {
      roundId: currRoundId,
      tournamentId,
      roundNumber: currRoundId,
      roundName: 'Grand Final',
      bracketType: 'GRAND_FINAL',
      matches: [],
    };
    const gfMatch = makeMatch(nextMatchId++, currRoundId, 1, 'GRAND_FINAL');
    gfMatch.sourceMatch1Id = wbFinal.matchId;
    gfMatch.sourceMatch2Id = lbFinal.matchId;
    wbFinal.winnerDestinationMatchId = gfMatch.matchId;
    lbFinal.winnerDestinationMatchId = gfMatch.matchId;
    wbFinal.loserDestinationMatchId = lbFinal.matchId;
    wbFinal.loserDestinationSlot = 2;
    gfRound.matches.push(gfMatch);
    rounds.push(gfRound);
    currRoundId++;

    if (tournament.rules.allowGrandFinalReset) {
      const resetRound: Round = {
        roundId: currRoundId,
        tournamentId,
        roundNumber: currRoundId,
        roundName: 'Grand Final Reset',
        bracketType: 'RESET_FINAL',
        matches: [],
      };
      const resetMatch = makeMatch(nextMatchId++, currRoundId, 1, 'RESET_FINAL');
      resetRound.matches.push(resetMatch);
      rounds.push(resetRound);
    }
  } else if (wbRounds.length === 1 && lbRounds.length === 0) {
    // Edge case: N = 2 (no LB rounds generated)
    const wbFinal = wbRounds[0].matches[0];
    const gfRound: Round = {
      roundId: currRoundId,
      tournamentId,
      roundNumber: currRoundId,
      roundName: 'Grand Final',
      bracketType: 'GRAND_FINAL',
      matches: [],
    };
    const gfMatch = makeMatch(nextMatchId++, currRoundId, 1, 'GRAND_FINAL');
    gfMatch.sourceMatch1Id = wbFinal.matchId;
    wbFinal.winnerDestinationMatchId = gfMatch.matchId;
    gfRound.matches.push(gfMatch);
    rounds.push(gfRound);
  }

  // Propagate initial R1 BYEs into WB (and mark LB R1 BYEs if both WB feeders were BYEs)
  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.status === 'COMPLETED' && m.winnerId !== -1) {
        propagateWinnerInRounds(rounds, m.matchId, m.winnerId);
      }
    }
  }

  return rounds;
}

export function buildPreviewSwissRound1(tournament: Tournament): Round[] {
  const seeded = sortByBackendRanking(tournament.participants);
  if (seeded.length < 2) return [];

  const round1: Round = {
    roundId: 1,
    tournamentId: tournament.tournamentId,
    roundNumber: 1,
    roundName: 'Round 1',
    bracketType: 'SWISS',
    matches: [],
  };

  let nextMatchId = 1;
  const pool = [...seeded];

  if (pool.length % 2 !== 0) {
    const byePlayer = pool.pop()!;
    const byeMatch = makeMatch(nextMatchId++, 1, 1, 'SWISS');
    byeMatch.participant1Id = byePlayer.id;
    byeMatch.participant2Id = -1;
    byeMatch.winnerId = byePlayer.id;
    byeMatch.status = 'COMPLETED';
    byeMatch.isBye = true;
    round1.matches.push(byeMatch);
  }

  const half = pool.length / 2;
  for (let i = 0; i < half; i++) {
    const m = makeMatch(nextMatchId++, 1, round1.matches.length + 1, 'SWISS');
    m.participant1Id = pool[i].id;
    m.participant2Id = pool[i + half].id;
    round1.matches.push(m);
  }

  return [round1];
}

export function buildPreviewGroupKnockout(
  tournament: Tournament,
): { groups: Group[]; error?: string } {
  const numGroups = tournament.rules.numberOfGroups;
  const qualifiersPerGroup = tournament.rules.qualifiersPerGroup;
  const participants = tournament.participants;

  if (numGroups <= 0) {
    return { groups: [], error: 'numberOfGroups must be greater than 0 for GROUP_KNOCKOUT.' };
  }
  if (qualifiersPerGroup <= 0) {
    return { groups: [], error: 'qualifiersPerGroup must be greater than 0 for GROUP_KNOCKOUT.' };
  }
  if (participants.length < numGroups) {
    return { groups: [], error: `Not enough participants (${participants.length}) for ${numGroups} groups.` };
  }
  const minGroupSize = Math.floor(participants.length / numGroups);
  if (minGroupSize < 2) {
    return { groups: [], error: `Each group must have at least 2 participants (min size ${minGroupSize}).` };
  }
  if (qualifiersPerGroup > minGroupSize) {
    return {
      groups: [],
      error: `qualifiersPerGroup (${qualifiersPerGroup}) cannot exceed smallest group size (${minGroupSize}).`,
    };
  }
  if (numGroups * qualifiersPerGroup < 2) {
    return { groups: [], error: 'Total qualifying participants must be at least 2.' };
  }

  const seeded = sortByBackendRanking(participants);
  const groups: Group[] = Array.from({ length: numGroups }, (_, i) => {
    const label = i < 26 ? String.fromCharCode(65 + i) : String(i + 1);
    return {
      groupId: i + 1,
      groupName: `Group ${label}`,
      participants: [],
      rounds: [],
      standings: [],
    };
  });

  // Snake seeding: A -> B -> ... -> Z -> Z -> ... -> B -> A
  let groupIdx = 0;
  let direction = 1;
  for (const p of seeded) {
    groups[groupIdx].participants.push(p);
    if (direction === 1) {
      if (groupIdx === numGroups - 1) direction = -1;
      else groupIdx++;
    } else {
      if (groupIdx === 0) direction = 1;
      else groupIdx--;
    }
  }

  let nextRoundId = 1;
  let nextMatchId = 1;
  for (const g of groups) {
    const gRounds = buildPreviewRoundRobinRounds(
      g.participants,
      tournament.tournamentId,
      nextRoundId,
      nextMatchId,
      `${g.groupName} - Round `,
      'GROUP_STAGE',
    );
    g.rounds = gRounds;
    for (const r of gRounds) {
      nextRoundId++;
      nextMatchId += r.matches.length;
    }
    g.standings = g.participants.map((p) => createEmptyStanding(p.id));
  }

  return { groups };
}

export function isGroupStageComplete(tournament: Tournament): boolean {
  if (tournament.groups.length === 0) return false;
  for (const g of tournament.groups) {
    if (g.rounds.length === 0) return false;
    for (const r of g.rounds) {
      for (const m of r.matches) {
        if (m.status !== 'COMPLETED' && m.status !== 'CANCELLED') {
          return false;
        }
      }
    }
  }
  return true;
}

export function generatePreviewTournamentFixtures(
  tournament: Tournament,
): { tournament: Tournament; rounds: Round[]; error?: string } {
  const next = structuredClone(tournament);
  const seeded = sortByBackendRanking(next.participants);

  if (seeded.length < 2) {
    return {
      tournament,
      rounds: [],
      error: 'At least 2 participants are required to generate fixtures.',
    };
  }

  const markOrigin = (t: Tournament) => {
    t.status = 'ONGOING';
    t.rules.customRules = {
      ...(t.rules.customRules ?? {}),
      fixtureOrigin: 'mock-preview',
    };
  };

  switch (next.rules.format) {
    case 'SINGLE_ELIMINATION': {
      const rounds = buildPreviewSingleEliminationRounds(seeded, next.tournamentId);
      next.rounds = rounds;
      next.groups = [];
      next.standings = [];
      markOrigin(next);
      return { tournament: next, rounds };
    }

    case 'ROUND_ROBIN': {
      const rounds = buildPreviewRoundRobinRounds(next.participants, next.tournamentId);
      next.rounds = rounds;
      next.groups = [];
      next.standings = next.participants.map((p) => createEmptyStanding(p.id));
      markOrigin(next);
      return { tournament: next, rounds };
    }

    case 'DOUBLE_ELIMINATION': {
      const rounds = buildPreviewDoubleEliminationRounds(next);
      next.rounds = rounds;
      next.groups = [];
      next.standings = next.participants.map((p) => createEmptyStanding(p.id));
      markOrigin(next);
      return { tournament: next, rounds };
    }

    case 'SWISS': {
      const rounds = buildPreviewSwissRound1(next);
      next.rounds = rounds;
      next.groups = [];
      next.standings = next.participants.map((p) => createEmptyStanding(p.id));
      markOrigin(next);
      return { tournament: next, rounds };
    }

    case 'GROUP_KNOCKOUT': {
      const { groups, error } = buildPreviewGroupKnockout(next);
      if (error) {
        return { tournament, rounds: [], error };
      }
      next.groups = groups;
      next.rounds = [];
      next.standings = [];
      markOrigin(next);
      return { tournament: next, rounds: [] };
    }
  }
}
