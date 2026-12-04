import type {
  BridgeHealthData,
  CreateTournamentPayload,
  EngineResponse,
  GenerateFixturesRequest,
  GenerateFixturesResponseData,
  GenerateNextRoundRequest,
  GenerateNextRoundResponseData,
  RecordResultRequest,
  RecordResultResponseData,
  ScheduleRequest,
  ScheduleResponseData,
  StandingsRequest,
  StandingsResponseData,
  TournamentService,
  ValidateScoreRequest,
} from './contracts';
import type { TournamentScheduleWorkspace } from '../types/scheduling';
import type { ScoreValidationResult, SportConfiguration } from '../types/sports';
import type { Tournament } from '../types/tournament';

/**
 * HTTP adapter targeting the planned thin FastAPI bridge (Phase 9).
 * Maps directly to python_engine/cli.py commands without rewriting engine logic.
 * Currently no FastAPI server is running in this repository; calls fail honestly with
 * BRIDGE_UNAVAILABLE rather than fabricating responses.
 */
function resolveDefaultApiBaseUrl(): string {
  try {
    const meta = import.meta as { env?: Record<string, string | undefined> };
    if (meta?.env?.VITE_API_BASE_URL) {
      return meta.env.VITE_API_BASE_URL;
    }
  } catch {
    // Ignored in non-Vite CJS test runners
  }
  return 'http://127.0.0.1:8000/api';
}

export class FastApiHttpAdapter implements TournamentService {
  public readonly mode = 'fastapi-bridge' as const;
  private readonly baseUrl: string;

  constructor(baseUrl: string = resolveDefaultApiBaseUrl()) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  private async request<T>(path: string, options?: RequestInit): Promise<EngineResponse<T>> {
    try {
      const response = await fetch(`${this.baseUrl}${path}`, {
        headers: {
          'Content-Type': 'application/json',
          ...(options?.headers ?? {}),
        },
        ...options,
      });

      let body: {
        success?: boolean;
        data?: T;
        error?: string;
        code?: string;
        details?: Record<string, unknown>;
      } = {};
      try {
        body = (await response.json()) as typeof body;
      } catch {
        return {
          success: false,
          error: `Unexpected non-JSON response (HTTP ${response.status}) from FastAPI bridge at ${this.baseUrl}.`,
          code: 'INVALID_BRIDGE_RESPONSE',
          source: 'fastapi-bridge',
        };
      }

      if (!response.ok || !body.success || body.data === undefined) {
        return {
          success: false,
          error: body.error || `HTTP ${response.status} from FastAPI bridge`,
          code: body.code || 'HTTP_ERROR',
          details: body.details,
          source: 'fastapi-bridge',
        };
      }

      return {
        success: true,
        data: body.data,
        source: 'fastapi-bridge',
      };
    } catch (err) {
      return {
        success: false,
        error:
          err instanceof Error
            ? `FastAPI HTTP bridge unreachable at ${this.baseUrl}: ${err.message}`
            : `FastAPI HTTP bridge unreachable at ${this.baseUrl}`,
        code: 'BRIDGE_UNAVAILABLE',
        source: 'fastapi-bridge',
      };
    }
  }

  checkHealth(): Promise<EngineResponse<BridgeHealthData>> {
    return this.request<BridgeHealthData>('/health', { method: 'GET' });
  }

  listTournaments(): Promise<EngineResponse<Tournament[]>> {
    return this.request<Tournament[]>('/tournaments', { method: 'GET' });
  }

  createTournament(payload: CreateTournamentPayload): Promise<EngineResponse<Tournament>> {
    return this.request<Tournament>('/tournaments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateTournament(tournament: Tournament): Promise<EngineResponse<Tournament>> {
    return this.request<Tournament>(`/tournaments/${tournament.tournamentId}`, {
      method: 'PUT',
      body: JSON.stringify(tournament),
    });
  }

  deleteTournament(
    tournamentId: number,
  ): Promise<EngineResponse<{ deleted: boolean; tournamentId: number }>> {
    return this.request<{ deleted: boolean; tournamentId: number }>(
      `/tournaments/${tournamentId}`,
      { method: 'DELETE' },
    );
  }

  listSports(): Promise<EngineResponse<SportConfiguration[]>> {
    return this.request<SportConfiguration[]>('/sports', { method: 'GET' });
  }

  generateFixtures(req: GenerateFixturesRequest): Promise<EngineResponse<GenerateFixturesResponseData>> {
    return this.request<GenerateFixturesResponseData>('/engine/generate', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  generateNextRound(req: GenerateNextRoundRequest): Promise<EngineResponse<GenerateNextRoundResponseData>> {
    return this.request<GenerateNextRoundResponseData>('/engine/generate-next-round', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  validateScore(req: ValidateScoreRequest): Promise<EngineResponse<ScoreValidationResult>> {
    return this.request<ScoreValidationResult>('/engine/validate-score', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  recordResult(req: RecordResultRequest): Promise<EngineResponse<RecordResultResponseData>> {
    return this.request<RecordResultResponseData>('/engine/record', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  getStandings(req: StandingsRequest): Promise<EngineResponse<StandingsResponseData>> {
    return this.request<StandingsResponseData>('/engine/standings', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  scheduleMatches(req: ScheduleRequest): Promise<EngineResponse<ScheduleResponseData>> {
    return this.request<ScheduleResponseData>('/engine/schedule', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  listScheduleWorkspaces(): Promise<EngineResponse<Record<string, TournamentScheduleWorkspace>>> {
    return this.request<Record<string, TournamentScheduleWorkspace>>('/schedules', {
      method: 'GET',
    });
  }

  persistScheduleWorkspace(
    tournamentId: number,
    workspace: TournamentScheduleWorkspace,
  ): Promise<EngineResponse<TournamentScheduleWorkspace>> {
    return this.request<TournamentScheduleWorkspace>(`/tournaments/${tournamentId}/schedule`, {
      method: 'PUT',
      body: JSON.stringify(workspace),
    });
  }
}
