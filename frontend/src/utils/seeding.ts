import type { SeedingMethod } from '../types/enums';
import type { Participant } from '../types/tournament';

/**
 * Mirrors C++ Participant::getRankingValue() and Python Participant.get_ranking_value():
 * - Player returns `ranking` (lower value = higher seed).
 * - Team returns `0` hardcoded in both C++ Team.h and Python participant.py.
 */
export function getBackendRankingValue(participant: Participant): number {
  if (participant.type === 'PLAYER') {
    return participant.ranking;
  }
  return 0;
}

/**
 * Sorts participants ascending by getBackendRankingValue(), matching
 * C++ TournamentEngine::seedParticipants() and Python BaseFormat.seed_participants().
 */
export function sortByBackendRanking(participants: Participant[]): Participant[] {
  return [...participants].sort((a, b) => getBackendRankingValue(a) - getBackendRankingValue(b));
}

/**
 * Fisher-Yates shuffle returning a new array.
 */
export function shuffleParticipants(
  participants: Participant[],
  rng: () => number = Math.random,
): Participant[] {
  const copy = [...participants];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Orders participants by an explicit ID sequence, appending any participants
 * not yet present in `orderedIds` at the end.
 */
export function orderByIdList(participants: Participant[], orderedIds: number[]): Participant[] {
  const byId = new Map(participants.map((p) => [p.id, p]));
  const result: Participant[] = [];
  const seen = new Set<number>();

  for (const id of orderedIds) {
    const found = byId.get(id);
    if (found && !seen.has(id)) {
      result.push(found);
      seen.add(id);
    }
  }

  for (const p of participants) {
    if (!seen.has(p.id)) {
      result.push(p);
    }
  }

  return result;
}

/**
 * Produces a seeded preview list for the selected SeedingMethod.
 * Note: Only 'RANKING' is executed by C++ / Python backend engines.
 * 'MANUAL', 'RANDOM', and 'HYBRID' are UI previews only.
 */
export function buildSeededPreview(
  participants: Participant[],
  method: SeedingMethod,
  options: {
    manualOrderIds?: number[];
    randomOrderIds?: number[];
    hybridProtectedCount?: number;
    hybridShuffledTailIds?: number[];
  } = {},
): Participant[] {
  if (participants.length === 0) return [];

  switch (method) {
    case 'RANKING':
      return sortByBackendRanking(participants);

    case 'MANUAL':
      return options.manualOrderIds && options.manualOrderIds.length > 0
        ? orderByIdList(participants, options.manualOrderIds)
        : [...participants];

    case 'RANDOM':
      return options.randomOrderIds && options.randomOrderIds.length > 0
        ? orderByIdList(participants, options.randomOrderIds)
        : [...participants];

    case 'HYBRID': {
      const ranked = sortByBackendRanking(participants);
      const protectedCount = Math.max(
        0,
        Math.min(ranked.length, options.hybridProtectedCount ?? Math.min(2, ranked.length)),
      );
      const topSeeds = ranked.slice(0, protectedCount);
      const tail = ranked.slice(protectedCount);
      const orderedTail =
        options.hybridShuffledTailIds && options.hybridShuffledTailIds.length > 0
          ? orderByIdList(tail, options.hybridShuffledTailIds)
          : tail;
      return [...topSeeds, ...orderedTail];
    }

    default:
      return sortByBackendRanking(participants);
  }
}

/**
 * Reads optional UI-only team ranking metadata stored in customRules.teamRankings.
 * This never overrides the backend's hardcoded Team.rankingValue = 0.
 */
export function getUiTeamRankingMap(customRules?: Record<string, unknown>): Record<number, number> {
  const raw = customRules?.teamRankings;
  if (!raw || typeof raw !== 'object') return {};
  const map: Record<number, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const id = Number(k);
    const val = Number(v);
    if (Number.isInteger(id) && Number.isFinite(val)) {
      map[id] = val;
    }
  }
  return map;
}
