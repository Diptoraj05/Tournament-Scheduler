import type { TournamentFormat } from '../types/enums';
import type { Participant } from '../types/tournament';

export interface BracketSlotPreview {
  slotIndex: number;
  seedNumber: number;
  participant: Participant | null;
  isBye: boolean;
}

export interface Round1MatchupPreview {
  matchNumber: number;
  slot1: BracketSlotPreview;
  slot2: BracketSlotPreview;
  isByeMatch: boolean;
  autoAdvanceWinner: Participant | null;
}

export interface SingleEliminationByePreview {
  participantCount: number;
  bracketSize: number;
  byeCount: number;
  numberOfRounds: number;
  slots: BracketSlotPreview[];
  round1Matchups: Round1MatchupPreview[];
}

/**
 * Exact match to C++ TournamentEngine::nextPowerOfTwo and Python BaseFormat.next_power_of_two.
 */
export function nextPowerOfTwo(n: number): number {
  let power = 1;
  while (power < n) {
    power *= 2;
  }
  return power;
}

/**
 * Exact match to C++ TournamentEngine::generateSeedPositions and Python BaseFormat.generate_seed_positions.
 * Example for bracketSize = 8: [1, 8, 4, 5, 2, 7, 3, 6].
 */
export function generateSeedPositions(bracketSize: number): number[] {
  let positions = [1, 2];
  let currentSize = 2;

  while (currentSize < bracketSize) {
    const nextSize = currentSize * 2;
    const newPositions: number[] = [];
    for (const seed of positions) {
      newPositions.push(seed);
      newPositions.push(nextSize + 1 - seed);
    }
    positions = newPositions;
    currentSize = nextSize;
  }

  return positions;
}

/**
 * Computes Single Elimination Round 1 bracket slots and BYE allocation
 * matching C++ TournamentEngine::generateKnockoutFromSeededParticipants().
 */
export function computeSingleEliminationByePreview(
  seededParticipants: Participant[],
): SingleEliminationByePreview {
  const participantCount = seededParticipants.length;
  if (participantCount < 2) {
    return {
      participantCount,
      bracketSize: participantCount === 1 ? 1 : 0,
      byeCount: 0,
      numberOfRounds: 0,
      slots: [],
      round1Matchups: [],
    };
  }

  const bracketSize = nextPowerOfTwo(participantCount);
  const byeCount = bracketSize - participantCount;
  const seedPositions = generateSeedPositions(bracketSize);

  let numberOfRounds = 0;
  let temp = bracketSize;
  while (temp > 1) {
    temp /= 2;
    numberOfRounds += 1;
  }

  const slots: BracketSlotPreview[] = seedPositions.map((seed, slotIndex) => {
    const participant = seed <= participantCount ? seededParticipants[seed - 1] : null;
    return {
      slotIndex,
      seedNumber: seed,
      participant,
      isBye: participant === null,
    };
  });

  const round1Matchups: Round1MatchupPreview[] = [];
  for (let i = 0; i < bracketSize; i += 2) {
    const slot1 = slots[i];
    const slot2 = slots[i + 1];
    const isByeMatch = slot1.isBye || slot2.isBye;
    const autoAdvanceWinner =
      slot1.participant && slot2.isBye
        ? slot1.participant
        : slot2.participant && slot1.isBye
          ? slot2.participant
          : null;

    round1Matchups.push({
      matchNumber: i / 2 + 1,
      slot1,
      slot2,
      isByeMatch,
      autoAdvanceWinner,
    });
  }

  return {
    participantCount,
    bracketSize,
    byeCount,
    numberOfRounds,
    slots,
    round1Matchups,
  };
}

export interface FormatByeSummary {
  format: TournamentFormat;
  usesPowerOfTwoBracket: boolean;
  title: string;
  details: string;
}

/**
 * Format-aware BYE explanation so Single Elimination BYE math is never
 * misapplied to Round Robin, Swiss, Double Elimination, or Group+Knockout.
 */
export function describeFormatByeBehavior(
  format: TournamentFormat,
  participantCount: number,
  numberOfGroups = 0,
  qualifiersPerGroup = 0,
): FormatByeSummary {
  switch (format) {
    case 'SINGLE_ELIMINATION': {
      const bracketSize = participantCount >= 2 ? nextPowerOfTwo(participantCount) : 0;
      const byes = participantCount >= 2 ? bracketSize - participantCount : 0;
      return {
        format,
        usesPowerOfTwoBracket: true,
        title: 'Single Elimination Power-of-Two BYE Allocation',
        details:
          participantCount < 2
            ? 'At least 2 participants are required to build a bracket.'
            : `${participantCount} participants expand to a ${bracketSize}-slot bracket with ${byes} Round 1 BYE(s) awarded to the top ${byes} seed(s).`,
      };
    }

    case 'DOUBLE_ELIMINATION': {
      const bracketSize = participantCount >= 2 ? nextPowerOfTwo(participantCount) : 0;
      const byes = participantCount >= 2 ? bracketSize - participantCount : 0;
      return {
        format,
        usesPowerOfTwoBracket: true,
        title: 'Double Elimination (WB + LB) BYE Propagation',
        details:
          participantCount < 2
            ? 'At least 2 participants are required for Double Elimination.'
            : `Winners Bracket Round 1 expands to ${bracketSize} slots (${byes} BYE(s)), and Python DoubleElimination also propagates resulting BYEs into Losers Bracket Round 1 so BYEs never count as losses.`,
      };
    }

    case 'ROUND_ROBIN':
      return {
        format,
        usesPowerOfTwoBracket: false,
        title: 'Round Robin Rotating Rest BYEs',
        details:
          participantCount < 2
            ? 'At least 2 participants are required for Round Robin.'
            : participantCount % 2 === 0
              ? `Even participant count (${participantCount}): 0 BYEs across ${participantCount - 1} rounds.`
              : `Odd participant count (${participantCount}): circle method inserts 1 virtual BYE slot so 1 participant sits out each of the ${participantCount} rounds.`,
      };

    case 'SWISS':
      return {
        format,
        usesPowerOfTwoBracket: false,
        title: 'Swiss Round-by-Round BYE Selection',
        details:
          participantCount < 2
            ? 'At least 2 participants are required for Swiss.'
            : participantCount % 2 === 0
              ? `Even participant count (${participantCount}): 0 BYEs in Round 1.`
              : `Odd participant count (${participantCount}): Round 1 assigns 1 BYE to the lowest-ranked seed; later rounds give BYEs to the lowest-ranked eligible participant who has not yet received a BYE.`,
      };

    case 'GROUP_KNOCKOUT': {
      const totalQualifiers = numberOfGroups * qualifiersPerGroup;
      const koBracket = totalQualifiers >= 2 ? nextPowerOfTwo(totalQualifiers) : 0;
      const koByes = totalQualifiers >= 2 ? koBracket - totalQualifiers : 0;
      return {
        format,
        usesPowerOfTwoBracket: false,
        title: 'Two-Stage BYEs (Groups + Knockout Qualifiers)',
        details:
          numberOfGroups > 0 && qualifiersPerGroup > 0
            ? `Group Stage uses Round Robin per group (any odd-sized group gets 1 rotating BYE per round). Knockout Stage advances ${totalQualifiers} qualifiers into a ${koBracket}-slot bracket (${koByes} knockout BYE(s)).`
            : 'Configure numberOfGroups and qualifiersPerGroup to preview group & qualifier BYEs.',
      };
    }
  }
}
