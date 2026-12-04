export type ParticipantType = 'PLAYER' | 'TEAM';

export type MatchStatus =
  | 'PENDING'
  | 'SCHEDULED'
  | 'LIVE'
  | 'COMPLETED'
  | 'POSTPONED'
  | 'CANCELLED';

export type TournamentFormat =
  | 'SINGLE_ELIMINATION'
  | 'ROUND_ROBIN'
  | 'GROUP_KNOCKOUT'
  | 'DOUBLE_ELIMINATION'
  | 'SWISS';

export type MatchFormat = 'BEST_OF_1' | 'BEST_OF_3' | 'BEST_OF_5';

export type SeedingMethod = 'RANKING' | 'MANUAL' | 'RANDOM' | 'HYBRID';

export type ByePolicy = 'HIGHEST_SEEDS' | 'RANDOM' | 'BALANCED';

export type TieBreakMethod =
  | 'HEAD_TO_HEAD'
  | 'GAME_DIFFERENCE'
  | 'POINT_DIFFERENCE'
  | 'TOTAL_POINTS'
  | 'BUCHHOLZ'
  | 'SONNEBORN_BERGER';

export type TournamentStatus =
  | 'DRAFT'
  | 'REGISTRATION_OPEN'
  | 'REGISTRATION_CLOSED'
  | 'ONGOING'
  | 'COMPLETED'
  | 'CANCELLED';

export type BracketType =
  | 'MAIN'
  | 'WINNERS_BRACKET'
  | 'LOSERS_BRACKET'
  | 'GRAND_FINAL'
  | 'RESET_FINAL'
  | 'SWISS'
  | 'ROUND_ROBIN'
  | 'GROUP_STAGE';

export type SchedulingStrategy = 'SEQUENTIAL' | 'PARALLEL' | 'EARLIEST_AVAILABLE';
