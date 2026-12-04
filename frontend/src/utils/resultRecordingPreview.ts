import type { ScoreValidationResult, SportScoreData } from '../types/sports';
import type { Group, Match, Participant, Round, Standing, Tournament } from '../types/tournament';
import { generateSeedPositions, nextPowerOfTwo } from './byePreview';
import {
  buildPreviewSingleEliminationRounds,
  createEmptyStanding,
  isGroupStageComplete,
  isMatchBye,
} from './fixturePreview';
import { computeAllowDrawsForMatch, validateSportScore } from './sportScoring';
import { recomputeSwissStandings, sortStandingsList } from './standings';

export { sortStandingsList };

function applyResultToStandingPair(
  standings: Standing[],
  p1Id: number,
  p2Id: number,
  val: ScoreValidationResult,
  pointsForWin: number,
  pointsForDraw: number,
  pointsForLoss: number,
): Standing[] {
  const map = new Map<number, Standing>();
  for (const s of standings) {
    map.set(s.participantId, {
      ...s,
      headToHeadWins: { ...s.headToHeadWins },
      opponentsPlayed: [...s.opponentsPlayed],
    });
  }
  if (!map.has(p1Id)) map.set(p1Id, createEmptyStanding(p1Id));
  if (!map.has(p2Id)) map.set(p2Id, createEmptyStanding(p2Id));

  const s1 = map.get(p1Id)!;
  const s2 = map.get(p2Id)!;

  const p1Games =
    typeof val.details.p1_games === 'number'
      ? val.details.p1_games
      : typeof val.details.p1_sets === 'number'
        ? val.details.p1_sets
        : val.isDraw
          ? 0
          : val.winnerId === p1Id
            ? 1
            : 0;
  const p2Games =
    typeof val.details.p2_games === 'number'
      ? val.details.p2_games
      : typeof val.details.p2_sets === 'number'
        ? val.details.p2_sets
        : val.isDraw
          ? 0
          : val.winnerId === p2Id
            ? 1
            : 0;

  s1.matchesPlayed += 1;
  s2.matchesPlayed += 1;
  s1.gamesWon += p1Games;
  s1.gamesLost += p2Games;
  s2.gamesWon += p2Games;
  s2.gamesLost += p1Games;
  s1.pointsScored += val.p1Score;
  s1.pointsConceded += val.p2Score;
  s2.pointsScored += val.p2Score;
  s2.pointsConceded += val.p1Score;
  s1.gameDifference = s1.gamesWon - s1.gamesLost;
  s2.gameDifference = s2.gamesWon - s2.gamesLost;
  s1.pointDifference = s1.pointsScored - s1.pointsConceded;
  s2.pointDifference = s2.pointsScored - s2.pointsConceded;
  s1.opponentsPlayed.push(p2Id);
  s2.opponentsPlayed.push(p1Id);

  if (val.isDraw) {
    s1.draws += 1;
    s2.draws += 1;
    s1.points += pointsForDraw;
    s2.points += pointsForDraw;
  } else if (val.winnerId === p1Id) {
    s1.wins += 1;
    s2.losses += 1;
    s1.points += pointsForWin;
    s2.points += pointsForLoss;
    s1.headToHeadWins[String(p2Id)] = (s1.headToHeadWins[String(p2Id)] ?? 0) + 1;
  } else {
    s2.wins += 1;
    s1.losses += 1;
    s2.points += pointsForWin;
    s1.points += pointsForLoss;
    s2.headToHeadWins[String(p1Id)] = (s2.headToHeadWins[String(p1Id)] ?? 0) + 1;
  }

  return Array.from(map.values());
}

function qualifyGroupStageParticipants(tournament: Tournament): Participant[] {
  if (!isGroupStageComplete(tournament)) return [];
  const q = tournament.rules.qualifiersPerGroup;
  if (q <= 0) return [];
  const numGroups = tournament.groups.length;
  if (numGroups * q < 2) return [];

  const groupQualifiers: Participant[][] = [];
  const seen = new Set<number>();

  for (const g of tournament.groups) {
    const sorted = sortStandingsList(g.standings, tournament.rules.tieBreakMethod);
    if (sorted.length < q) return [];
    const tier: Participant[] = [];
    for (let rankIdx = 0; rankIdx < q; rankIdx++) {
      const pid = sorted[rankIdx].participantId;
      const participant = tournament.participants.find((p) => p.id === pid);
      if (!participant || seen.has(pid)) return [];
      seen.add(pid);
      tier.push(participant);
    }
    groupQualifiers.push(tier);
  }

  const totalQualifiers = numGroups * q;
  const bracketSize = nextPowerOfTwo(totalQualifiers);
  const seedPositions = generateSeedPositions(bracketSize);

  let tiers: number[][] = Array.from({ length: q }, () =>
    Array.from({ length: numGroups }, (_, gIdx) => gIdx),
  );

  if (numGroups > 1 && q > 1) {
    const hasSameGroupR1 = (candidate: number[][]): boolean => {
      const seedToGroup: number[] = [];
      for (let rIdx = 0; rIdx < q; rIdx++) {
        for (const gIdx of candidate[rIdx]) seedToGroup.push(gIdx);
      }
      for (let i = 0; i < bracketSize; i += 2) {
        const s1 = seedPositions[i];
        const s2 = seedPositions[i + 1];
        if (s1 <= totalQualifiers && s2 <= totalQualifiers) {
          if (seedToGroup[s1 - 1] === seedToGroup[s2 - 1]) return true;
        }
      }
      return false;
    };

    if (hasSameGroupR1(tiers)) {
      for (let shift = 1; shift < numGroups; shift++) {
        const shifted: number[][] = [
          [...tiers[0]],
          ...Array.from({ length: q - 1 }, (_, idx) => {
            const rankIdx = idx + 1;
            return Array.from(
              { length: numGroups },
              (__, gIdx) => tiers[rankIdx][(gIdx + shift * rankIdx) % numGroups],
            );
          }),
        ];
        if (!hasSameGroupR1(shifted)) {
          tiers = shifted;
          break;
        }
      }
    }
  }

  const qualified: Participant[] = [];
  for (let rankIdx = 0; rankIdx < q; rankIdx++) {
    for (const gIdx of tiers[rankIdx]) {
      qualified.push(groupQualifiers[gIdx][rankIdx]);
    }
  }
  return qualified;
}

function propagateKnockoutWinner(rounds: Round[], matchId: number, winnerId: number): void {
  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.sourceMatch1Id === matchId) m.participant1Id = winnerId;
      if (m.sourceMatch2Id === matchId) m.participant2Id = winnerId;
    }
  }
}

function findMatchByIdInRounds(rounds: Round[], matchId: number): Match | null {
  for (const r of rounds) {
    const m = r.matches.find((item) => item.matchId === matchId);
    if (m) return m;
  }
  return null;
}

export interface PreviewRecordOutcome {
  success: boolean;
  error?: string;
  validation?: ScoreValidationResult;
  tournament?: Tournament;
}

/**
 * Validates and records a match result in Mock Preview state without calling backend.
 * Rejects BYE matches, incomplete/unknown slots, and already-completed matches.
 */
export function recordPreviewMatchResult(
  tournament: Tournament,
  matchId: number,
  scoreData: SportScoreData,
): PreviewRecordOutcome {
  const next = structuredClone(tournament);

  let targetMatch: Match | null = null;
  let targetGroup: Group | null = null;

  for (const g of next.groups) {
    for (const r of g.rounds) {
      const m = r.matches.find((item) => item.matchId === matchId);
      if (m) {
        targetMatch = m;
        targetGroup = g;
        break;
      }
    }
    if (targetMatch) break;
  }

  if (!targetMatch) {
    targetMatch = findMatchByIdInRounds(next.rounds, matchId);
  }

  if (!targetMatch) {
    return { success: false, error: `Match #${matchId} not found in tournament.` };
  }

  if (isMatchBye(targetMatch)) {
    return { success: false, error: `Match #${matchId} is a BYE match and cannot be scored.` };
  }

  if (targetMatch.status === 'COMPLETED' || targetMatch.status === 'CANCELLED') {
    return {
      success: false,
      error: `Match #${matchId} is already ${targetMatch.status}. Duplicate submissions are blocked.`,
    };
  }

  if (targetMatch.participant1Id === -1 || targetMatch.participant2Id === -1) {
    return {
      success: false,
      error: `Match #${matchId} does not have both participants assigned yet.`,
    };
  }

  const allowDraws = computeAllowDrawsForMatch(next, matchId);
  const validation = validateSportScore(
    next.sport,
    targetMatch.participant1Id,
    targetMatch.participant2Id,
    scoreData,
    allowDraws,
  );

  if (!validation.isValid) {
    return {
      success: false,
      error: validation.errorMessage || 'Score validation failed.',
      validation,
    };
  }

  targetMatch.winnerId = validation.isDraw ? -1 : validation.winnerId;
  targetMatch.loserId = validation.isDraw ? -1 : validation.loserId;
  targetMatch.status = 'COMPLETED';
  targetMatch.scoreData = {
    ...(scoreData as Record<string, unknown>),
    p1_score: validation.p1Score,
    p2_score: validation.p2Score,
    p1_games:
      typeof validation.details.p1_games === 'number'
        ? validation.details.p1_games
        : typeof validation.details.p1_sets === 'number'
          ? validation.details.p1_sets
          : undefined,
    p2_games:
      typeof validation.details.p2_games === 'number'
        ? validation.details.p2_games
        : typeof validation.details.p2_sets === 'number'
          ? validation.details.p2_sets
          : undefined,
    is_draw: validation.isDraw,
    score_summary: validation.summary,
  };

  next.rules.customRules = {
    ...(next.rules.customRules ?? {}),
    resultOrigin: 'mock-preview',
  };

  const format = next.rules.format;

  if (targetGroup) {
    targetGroup.standings = applyResultToStandingPair(
      targetGroup.standings,
      targetMatch.participant1Id,
      targetMatch.participant2Id,
      validation,
      next.rules.pointsForWin,
      next.rules.pointsForDraw,
      next.rules.pointsForLoss,
    );
    targetGroup.standings = sortStandingsList(targetGroup.standings, next.rules.tieBreakMethod);

    if (next.rounds.length === 0 && isGroupStageComplete(next)) {
      const qualified = qualifyGroupStageParticipants(next);
      if (qualified.length >= 2) {
        let maxRoundId = 0;
        let maxMatchId = 0;
        for (const g of next.groups) {
          for (const r of g.rounds) {
            maxRoundId = Math.max(maxRoundId, r.roundId);
            for (const m of r.matches) {
              maxMatchId = Math.max(maxMatchId, m.matchId);
            }
          }
        }
        next.rounds = buildPreviewSingleEliminationRounds(
          qualified,
          next.tournamentId,
          maxRoundId + 1,
          maxMatchId + 1,
          'Knockout ',
        );
      }
    }
  } else if (format === 'SINGLE_ELIMINATION' || format === 'GROUP_KNOCKOUT') {
    propagateKnockoutWinner(next.rounds, matchId, targetMatch.winnerId);
    const finalRound = next.rounds[next.rounds.length - 1];
    if (finalRound?.matches.length === 1 && finalRound.matches[0].status === 'COMPLETED') {
      next.status = 'COMPLETED';
    }
  } else if (format === 'DOUBLE_ELIMINATION') {
    // Propagate winner
    if (targetMatch.winnerDestinationMatchId !== -1) {
      const dest = findMatchByIdInRounds(next.rounds, targetMatch.winnerDestinationMatchId);
      if (dest) {
        if (dest.sourceMatch1Id === matchId) dest.participant1Id = targetMatch.winnerId;
        else if (dest.sourceMatch2Id === matchId) dest.participant2Id = targetMatch.winnerId;
        else if (dest.participant1Id === -1) dest.participant1Id = targetMatch.winnerId;
        else dest.participant2Id = targetMatch.winnerId;
      }
    } else {
      propagateKnockoutWinner(next.rounds, matchId, targetMatch.winnerId);
    }

    // Drop loser into Losers Bracket
    if (targetMatch.loserDestinationMatchId !== -1 && targetMatch.loserId !== -1) {
      const loserDest = findMatchByIdInRounds(next.rounds, targetMatch.loserDestinationMatchId);
      if (loserDest) {
        if (targetMatch.loserDestinationSlot === 2) loserDest.participant2Id = targetMatch.loserId;
        else loserDest.participant1Id = targetMatch.loserId;
      }
    }

    // Handle Grand Final / Reset Final completion
    if (targetMatch.bracketType === 'GRAND_FINAL') {
      const resetMatch = next.rounds
        .filter((r) => r.bracketType === 'RESET_FINAL')
        .flatMap((r) => r.matches)[0];

      if (targetMatch.winnerId === targetMatch.participant2Id && resetMatch && next.rules.allowGrandFinalReset) {
        resetMatch.participant1Id = targetMatch.participant1Id;
        resetMatch.participant2Id = targetMatch.participant2Id;
      } else {
        if (resetMatch) {
          resetMatch.status = 'CANCELLED';
        }
        next.status = 'COMPLETED';
      }
    } else if (targetMatch.bracketType === 'RESET_FINAL') {
      next.status = 'COMPLETED';
    }
  } else if (format === 'ROUND_ROBIN') {
    next.standings = applyResultToStandingPair(
      next.standings,
      targetMatch.participant1Id,
      targetMatch.participant2Id,
      validation,
      next.rules.pointsForWin,
      next.rules.pointsForDraw,
      next.rules.pointsForLoss,
    );
    next.standings = sortStandingsList(next.standings, next.rules.tieBreakMethod);

    const allDone = next.rounds.every((r) =>
      r.matches.every((m) => m.status === 'COMPLETED' || m.status === 'CANCELLED'),
    );
    if (allDone) next.status = 'COMPLETED';
  } else if (format === 'SWISS') {
    next.standings = recomputeSwissStandings(next);
  }

  return {
    success: true,
    validation,
    tournament: next,
  };
}
