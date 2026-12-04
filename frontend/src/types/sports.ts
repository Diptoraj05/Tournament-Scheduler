export type SportName =
  | 'Badminton'
  | 'Football'
  | 'Cricket'
  | 'Tennis'
  | 'Table Tennis'
  | 'Basketball'
  | 'Hockey';

export interface SportConfiguration {
  sportName: SportName;
  defaultMatchDurationMinutes: number;
  defaultRestMinutes: number;
  allowsDrawsByNature: boolean;
  cppNativeSupport: boolean;
  pythonEngineSupport: boolean;
  rulesSummary: string;
  scoreContractSummary: string;
}

export interface BadmintonGameScore {
  score1: number;
  score2: number;
}

export interface BadmintonScoreData {
  games: BadmintonGameScore[];
}

export interface FootballScoreData {
  goals1: number;
  goals2: number;
  extra_time?: { goals1: number; goals2: number };
  penalties?: { goals1: number; goals2: number };
}

export interface CricketInningsScore {
  runs: number;
  wickets: number;
  overs: number;
}

export interface CricketScoreData {
  innings1: CricketInningsScore;
  innings2: CricketInningsScore;
  super_over?: { runs1: number; runs2: number };
}

export interface TennisSetScore {
  g1: number;
  g2: number;
}

export interface TennisScoreData {
  sets: TennisSetScore[];
}

export interface TableTennisGameScore {
  s1: number;
  s2: number;
}

export interface TableTennisScoreData {
  games: TableTennisGameScore[];
}

export interface BasketballScoreData {
  points1?: number;
  points2?: number;
  quarters?: Array<[number, number]>;
  overtimes?: Array<[number, number]>;
  overtime_count?: number;
}

export interface HockeyScoreData {
  goals1?: number;
  goals2?: number;
  periods?: Array<[number, number]>;
  overtime?: { goals1: number; goals2: number };
  shootout?: { goals1: number; goals2: number };
}

export type SportScoreData =
  | BadmintonScoreData
  | FootballScoreData
  | CricketScoreData
  | TennisScoreData
  | TableTennisScoreData
  | BasketballScoreData
  | HockeyScoreData
  | Record<string, unknown>;

export interface ScoreValidationResult {
  isValid: boolean;
  winnerId: number;
  loserId: number;
  isDraw: boolean;
  p1Score: number;
  p2Score: number;
  summary: string;
  errorMessage?: string;
  details: Record<string, unknown>;
}
