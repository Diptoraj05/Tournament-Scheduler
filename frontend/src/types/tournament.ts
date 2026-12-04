import type {
  BracketType,
  ByePolicy,
  MatchFormat,
  MatchStatus,
  ParticipantType,
  SeedingMethod,
  TieBreakMethod,
  TournamentFormat,
  TournamentStatus,
} from './enums';

export interface BaseParticipant {
  id: number;
  name: string;
  type: ParticipantType;
  rankingValue: number;
}

export interface PlayerParticipant extends BaseParticipant {
  type: 'PLAYER';
  ranking: number;
  rating: number;
}

export interface TeamParticipant extends BaseParticipant {
  type: 'TEAM';
  memberIds: number[];
}

export type Participant = PlayerParticipant | TeamParticipant;

export interface TournamentRules {
  format: TournamentFormat;
  matchFormat: MatchFormat;
  pointsPerGame: number;
  winBy: number;
  maximumPoints: number;
  seedingMethod: SeedingMethod;
  byePolicy: ByePolicy;
  restMinutes: number;
  matchDurationMinutes: number;
  tieBreakMethod: TieBreakMethod;
  numberOfGroups: number;
  qualifiersPerGroup: number;
  // Extended Phase 8 Python Engine rules
  swissRounds: number;
  allowGrandFinalReset: boolean;
  pointsForWin: number;
  pointsForDraw: number;
  pointsForLoss: number;
  customRules?: Record<string, unknown>;
}

export interface Match {
  matchId: number;
  roundId: number;
  matchNumber: number;
  participant1Id: number;
  participant2Id: number;
  sourceMatch1Id: number;
  sourceMatch2Id: number;
  winnerId: number;
  loserId: number;
  status: MatchStatus;
  bracketType: BracketType;
  winnerDestinationMatchId: number;
  loserDestinationMatchId: number;
  loserDestinationSlot: number;
  isBye: boolean;
  scoreData: Record<string, unknown>;
}

export interface Round {
  roundId: number;
  tournamentId: number;
  roundNumber: number;
  roundName: string;
  bracketType: BracketType;
  matches: Match[];
}

export interface Standing {
  participantId: number;
  matchesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
  gamesWon: number;
  gamesLost: number;
  pointsScored: number;
  pointsConceded: number;
  gameDifference: number;
  pointDifference: number;
  headToHeadWins: Record<string, number>;
  opponentsPlayed: number[];
  byeCount: number;
  buchholzScore: number;
  sonnebornBergerScore: number;
}

export interface Group {
  groupId: number;
  groupName: string;
  participants: Participant[];
  rounds: Round[];
  standings: Standing[];
}

export interface Tournament {
  tournamentId: number;
  name: string;
  sport: string;
  category: string;
  status: TournamentStatus;
  rules: TournamentRules;
  participants: Participant[];
  rounds: Round[];
  standings: Standing[];
  groups: Group[];
}
