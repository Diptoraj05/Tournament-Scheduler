import type {
  ScheduleResult,
  SchedulingRules,
  TournamentScheduleWorkspace,
  Venue,
} from '../types/scheduling';
import type { ScoreValidationResult, SportConfiguration, SportScoreData } from '../types/sports';
import type { Round, Standing, Tournament } from '../types/tournament';

export interface StorageHealthInfo {
  type: string;
  path: string;
  exists: boolean;
  tournamentCount: number;
  scheduleWorkspaceCount: number;
  recoveredFromCorruption: boolean;
  warning?: string | null;
}

export interface EngineSuccessEnvelope<T> {
  success: true;
  data: T;
  /** Clearly indicates whether data came from the local UI preview adapter or a live backend bridge. */
  source: 'mock-preview' | 'fastapi-bridge';
}

export interface EngineErrorEnvelope {
  success: false;
  error: string;
  code: string;
  details?: Record<string, unknown>;
  source: 'mock-preview' | 'fastapi-bridge';
}

export type EngineResponse<T> = EngineSuccessEnvelope<T> | EngineErrorEnvelope;

export interface BridgeHealthData {
  status: 'ok' | 'degraded' | 'preview-only';
  mode: 'mock-preview' | 'fastapi-bridge';
  cppEngine: {
    available: boolean;
    binaryPath?: string;
    formats: string[];
  };
  pythonEngine: {
    available: boolean;
    executable?: string;
    scriptPath?: string;
    formats: string[];
  };
  sportsCount: number;
  formats: string[];
  storage?: StorageHealthInfo;
}

export interface GenerateFixturesRequest {
  tournament: Tournament;
}

export interface GenerateFixturesResponseData {
  tournament: Tournament;
  rounds: Round[];
}

export interface GenerateNextRoundRequest {
  tournament: Tournament;
}

export interface GenerateNextRoundResponseData {
  round: Round | null;
  tournament: Tournament;
  tournamentFinished: boolean;
}

export interface ValidateScoreRequest {
  sportName: string;
  participant1Id: number;
  participant2Id: number;
  scoreData: SportScoreData;
  allowDraws: boolean;
}

export interface RecordResultRequest {
  tournament: Tournament;
  matchId: number;
  winnerId?: number;
  loserId?: number;
  isDraw?: boolean;
  scoreData?: SportScoreData;
}

export interface RecordResultResponseData {
  recorded: boolean;
  matchId: number;
  winnerId: number;
  loserId: number;
  isDraw: boolean;
  tournament: Tournament;
}

export interface StandingsRequest {
  tournament: Tournament;
}

export interface StandingsResponseData {
  standings: Standing[];
  tournament: Tournament;
}

export interface ScheduleRequest {
  tournament: Tournament;
  venues: Venue[];
  rules: SchedulingRules;
}

export interface ScheduleResponseData {
  scheduleResult: ScheduleResult;
}

export type CreateTournamentPayload = Omit<Tournament, 'tournamentId'>;

export interface TournamentService {
  readonly mode: 'mock-preview' | 'fastapi-bridge';
  checkHealth?(): Promise<EngineResponse<BridgeHealthData>>;
  listTournaments(): Promise<EngineResponse<Tournament[]>>;
  createTournament(payload: CreateTournamentPayload): Promise<EngineResponse<Tournament>>;
  updateTournament(tournament: Tournament): Promise<EngineResponse<Tournament>>;
  deleteTournament?(
    tournamentId: number,
  ): Promise<EngineResponse<{ deleted: boolean; tournamentId: number }>>;
  listSports(): Promise<EngineResponse<SportConfiguration[]>>;
  generateFixtures(req: GenerateFixturesRequest): Promise<EngineResponse<GenerateFixturesResponseData>>;
  generateNextRound(req: GenerateNextRoundRequest): Promise<EngineResponse<GenerateNextRoundResponseData>>;
  validateScore(req: ValidateScoreRequest): Promise<EngineResponse<ScoreValidationResult>>;
  recordResult(req: RecordResultRequest): Promise<EngineResponse<RecordResultResponseData>>;
  getStandings(req: StandingsRequest): Promise<EngineResponse<StandingsResponseData>>;
  scheduleMatches(req: ScheduleRequest): Promise<EngineResponse<ScheduleResponseData>>;
  listScheduleWorkspaces?(): Promise<EngineResponse<Record<string, TournamentScheduleWorkspace>>>;
  persistScheduleWorkspace?(
    tournamentId: number,
    workspace: TournamentScheduleWorkspace,
  ): Promise<EngineResponse<TournamentScheduleWorkspace>>;
}
