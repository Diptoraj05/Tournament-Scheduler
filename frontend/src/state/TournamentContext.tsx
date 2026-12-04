import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  getTournamentService,
  MockPreviewAdapter,
  type AdapterMode,
  type BridgeHealthData,
  type CreateTournamentPayload,
  type EngineResponse,
  type GenerateFixturesResponseData,
  type GenerateNextRoundResponseData,
  type RecordResultRequest,
  type RecordResultResponseData,
  type ScheduleResponseData,
  type StandingsResponseData,
  type ValidateScoreRequest,
} from '../api';
import type {
  SchedulingRules,
  TournamentScheduleWorkspace,
  Venue,
} from '../types/scheduling';
import type { ScoreValidationResult } from '../types/sports';
import type { Tournament } from '../types/tournament';
import {
  createDefaultSchedulingRules,
  createDefaultVenuesForTournament,
} from '../utils/schedulingPreview';

interface TournamentContextValue {
  adapterMode: AdapterMode;
  setAdapterMode: (mode: AdapterMode) => void;
  tournaments: Tournament[];
  selectedTournamentId: number | null;
  setSelectedTournamentId: (id: number | null) => void;
  selectedTournament: Tournament | null;
  loading: boolean;
  error: string | null;
  bridgeHealth: BridgeHealthData | null;
  checkingHealth: boolean;
  scheduleWorkspaces: Record<number, TournamentScheduleWorkspace>;
  checkBridgeConnection: () => Promise<EngineResponse<BridgeHealthData>>;
  refreshTournaments: () => Promise<void>;
  createTournament: (payload: CreateTournamentPayload) => Promise<EngineResponse<Tournament>>;
  updateTournament: (tournament: Tournament) => Promise<EngineResponse<Tournament>>;
  deleteTournament: (
    tournamentId: number,
  ) => Promise<EngineResponse<{ deleted: boolean; tournamentId: number }>>;
  generateTournamentFixtures: (tournament: Tournament) => Promise<EngineResponse<GenerateFixturesResponseData>>;
  generateTournamentNextRound: (tournament: Tournament) => Promise<EngineResponse<GenerateNextRoundResponseData>>;
  validateMatchScore: (req: ValidateScoreRequest) => Promise<EngineResponse<ScoreValidationResult>>;
  recordMatchResult: (req: RecordResultRequest) => Promise<EngineResponse<RecordResultResponseData>>;
  refreshTournamentStandings: (tournament: Tournament) => Promise<EngineResponse<StandingsResponseData>>;
  getTournamentScheduleWorkspace: (tournament: Tournament) => TournamentScheduleWorkspace;
  saveTournamentScheduleWorkspace: (
    tournamentId: number,
    workspace: TournamentScheduleWorkspace,
  ) => void;
  runTournamentSchedule: (
    tournament: Tournament,
    venues: Venue[],
    rules: SchedulingRules,
  ) => Promise<EngineResponse<ScheduleResponseData>>;
}

const TournamentContext = createContext<TournamentContextValue | undefined>(undefined);

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const [adapterMode, setAdapterMode] = useState<AdapterMode>('mock-preview');
  const [tournaments, setTournaments] = useState<Tournament[]>([]);
  const [selectedTournamentId, setSelectedTournamentId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [bridgeHealth, setBridgeHealth] = useState<BridgeHealthData | null>(null);
  const [checkingHealth, setCheckingHealth] = useState<boolean>(false);
  const [scheduleWorkspaces, setScheduleWorkspaces] = useState<
    Record<number, TournamentScheduleWorkspace>
  >({});

  const checkBridgeConnection = useCallback(async (): Promise<EngineResponse<BridgeHealthData>> => {
    const service = getTournamentService(adapterMode);
    if (!service.checkHealth) {
      return {
        success: false,
        error: 'Health check unsupported on active service.',
        code: 'UNSUPPORTED',
        source: adapterMode,
      };
    }
    setCheckingHealth(true);
    const res = await service.checkHealth();
    setCheckingHealth(false);
    if (res.success) {
      setBridgeHealth(res.data);
    } else {
      setBridgeHealth(null);
    }
    return res;
  }, [adapterMode]);

  const buildFallbackWorkspace = useCallback((t: Tournament): TournamentScheduleWorkspace => {
    const venues = createDefaultVenuesForTournament(t);
    return {
      venues,
      rules: createDefaultSchedulingRules(t, venues.length),
      scheduleResult: null,
      lastUpdatedAt: null,
    };
  }, []);

  const handleBridgeFailure = useCallback(
    <T,>(response: EngineResponse<T>) => {
      if (!response.success && response.code === 'BRIDGE_UNAVAILABLE' && adapterMode === 'fastapi-bridge') {
        setError(response.error);
        setBridgeHealth(null);
      }
    },
    [adapterMode],
  );

  const refreshTournaments = useCallback(async () => {
    setLoading(true);
    setError(null);
    const service = getTournamentService(adapterMode);
    if (adapterMode === 'fastapi-bridge') {
      await checkBridgeConnection();
    } else {
      setBridgeHealth(null);
    }
    const response = await service.listTournaments();
    if (response.success) {
      let remoteSchedules: Record<string, TournamentScheduleWorkspace> = {};
      if (service.listScheduleWorkspaces) {
        const schedRes = await service.listScheduleWorkspaces();
        if (schedRes.success) {
          remoteSchedules = schedRes.data;
        }
      }
      setTournaments(response.data);
      setScheduleWorkspaces((prev) => {
        const next: Record<number, TournamentScheduleWorkspace> = {};
        for (const t of response.data) {
          const remoteWs = remoteSchedules[String(t.tournamentId)];
          if (remoteWs) {
            next[t.tournamentId] = remoteWs;
          } else if (service instanceof MockPreviewAdapter) {
            next[t.tournamentId] = service.getScheduleWorkspace(t);
          } else {
            next[t.tournamentId] = prev[t.tournamentId] ?? buildFallbackWorkspace(t);
          }
        }
        return next;
      });
      setSelectedTournamentId((prev) => {
        if (prev !== null && response.data.some((t) => t.tournamentId === prev)) {
          return prev;
        }
        return response.data[0]?.tournamentId ?? null;
      });
    } else {
      setError(response.error);
      if (adapterMode === 'fastapi-bridge') {
        setTournaments([]);
        setSelectedTournamentId(null);
        setScheduleWorkspaces({});
      }
    }
    setLoading(false);
  }, [adapterMode, buildFallbackWorkspace, checkBridgeConnection]);

  useEffect(() => {
    void refreshTournaments();
  }, [refreshTournaments]);

  // Automatic recovery polling when FastAPI bridge is disconnected or restarted
  useEffect(() => {
    if (adapterMode !== 'fastapi-bridge') return;
    if (!error && bridgeHealth !== null) return;

    const timer = setInterval(() => {
      const service = getTournamentService('fastapi-bridge');
      if (!service.checkHealth) return;
      void service.checkHealth().then((res) => {
        if (res.success) {
          void refreshTournaments();
        }
      });
    }, 5000);

    return () => clearInterval(timer);
  }, [adapterMode, bridgeHealth, error, refreshTournaments]);

  const createTournament = useCallback(
    async (payload: CreateTournamentPayload): Promise<EngineResponse<Tournament>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.createTournament(payload);
      if (response.success) {
        setTournaments((prev) => [...prev, response.data]);
        setScheduleWorkspaces((prev) => ({
          ...prev,
          [response.data.tournamentId]:
            service instanceof MockPreviewAdapter
              ? service.getScheduleWorkspace(response.data)
              : buildFallbackWorkspace(response.data),
        }));
        setSelectedTournamentId(response.data.tournamentId);
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, buildFallbackWorkspace, handleBridgeFailure],
  );

  const updateTournament = useCallback(
    async (updated: Tournament): Promise<EngineResponse<Tournament>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.updateTournament(updated);
      if (response.success) {
        setTournaments((prev) =>
          prev.map((t) => (t.tournamentId === response.data.tournamentId ? response.data : t)),
        );
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const deleteTournament = useCallback(
    async (
      tournamentId: number,
    ): Promise<EngineResponse<{ deleted: boolean; tournamentId: number }>> => {
      const service = getTournamentService(adapterMode);
      if (!service.deleteTournament) {
        return {
          success: false,
          error: 'Delete operation unsupported by active service.',
          code: 'UNSUPPORTED',
          source: adapterMode,
        };
      }
      const response = await service.deleteTournament(tournamentId);
      if (response.success) {
        setTournaments((prev) => {
          const remaining = prev.filter((t) => t.tournamentId !== tournamentId);
          setSelectedTournamentId((curr) =>
            curr === tournamentId ? (remaining[0]?.tournamentId ?? null) : curr,
          );
          return remaining;
        });
        setScheduleWorkspaces((prev) => {
          const copy = { ...prev };
          delete copy[tournamentId];
          return copy;
        });
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const generateTournamentFixtures = useCallback(
    async (tournament: Tournament): Promise<EngineResponse<GenerateFixturesResponseData>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.generateFixtures({ tournament });
      if (response.success) {
        setTournaments((prev) =>
          prev.map((t) =>
            t.tournamentId === response.data.tournament.tournamentId
              ? response.data.tournament
              : t,
          ),
        );
        const tid = response.data.tournament.tournamentId;
        setScheduleWorkspaces((prev) => {
          const existing = prev[tid];
          if (!existing || !existing.scheduleResult) return prev;
          const cleared: TournamentScheduleWorkspace = {
            ...existing,
            scheduleResult: null,
            lastUpdatedAt: new Date().toISOString(),
          };
          if (service instanceof MockPreviewAdapter) {
            service.saveScheduleWorkspace(tid, cleared);
          }
          return { ...prev, [tid]: cleared };
        });
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const generateTournamentNextRound = useCallback(
    async (tournament: Tournament): Promise<EngineResponse<GenerateNextRoundResponseData>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.generateNextRound({ tournament });
      if (response.success) {
        setTournaments((prev) =>
          prev.map((t) =>
            t.tournamentId === response.data.tournament.tournamentId
              ? response.data.tournament
              : t,
          ),
        );
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const validateMatchScore = useCallback(
    async (req: ValidateScoreRequest): Promise<EngineResponse<ScoreValidationResult>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.validateScore(req);
      handleBridgeFailure(response);
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const recordMatchResult = useCallback(
    async (req: RecordResultRequest): Promise<EngineResponse<RecordResultResponseData>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.recordResult(req);
      if (response.success) {
        setTournaments((prev) =>
          prev.map((t) =>
            t.tournamentId === response.data.tournament.tournamentId
              ? response.data.tournament
              : t,
          ),
        );
        const tid = response.data.tournament.tournamentId;
        setScheduleWorkspaces((prev) => {
          const existing = prev[tid];
          if (!existing || !existing.scheduleResult) return prev;
          const updatedMatches = existing.scheduleResult.scheduledMatches.map((sm) =>
            sm.matchId === response.data.matchId ? { ...sm, status: 'COMPLETED' } : sm,
          );
          const nextWorkspace: TournamentScheduleWorkspace = {
            ...existing,
            scheduleResult: {
              ...existing.scheduleResult,
              scheduledMatches: updatedMatches,
            },
          };
          if (service instanceof MockPreviewAdapter) {
            service.saveScheduleWorkspace(tid, nextWorkspace);
          }
          return { ...prev, [tid]: nextWorkspace };
        });
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const refreshTournamentStandings = useCallback(
    async (tournament: Tournament): Promise<EngineResponse<StandingsResponseData>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.getStandings({ tournament });
      if (response.success) {
        setTournaments((prev) =>
          prev.map((t) =>
            t.tournamentId === response.data.tournament.tournamentId
              ? response.data.tournament
              : t,
          ),
        );
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const getTournamentScheduleWorkspace = useCallback(
    (tournament: Tournament): TournamentScheduleWorkspace => {
      const existing = scheduleWorkspaces[tournament.tournamentId];
      if (existing) return existing;
      const service = getTournamentService(adapterMode);
      if (service instanceof MockPreviewAdapter) {
        return service.getScheduleWorkspace(tournament);
      }
      return buildFallbackWorkspace(tournament);
    },
    [adapterMode, buildFallbackWorkspace, scheduleWorkspaces],
  );

  const saveTournamentScheduleWorkspace = useCallback(
    (tournamentId: number, workspace: TournamentScheduleWorkspace) => {
      const service = getTournamentService(adapterMode);
      const nextWorkspace: TournamentScheduleWorkspace = {
        ...workspace,
        lastUpdatedAt: new Date().toISOString(),
      };
      if (service instanceof MockPreviewAdapter) {
        service.saveScheduleWorkspace(tournamentId, nextWorkspace);
      } else if (service.persistScheduleWorkspace) {
        void service.persistScheduleWorkspace(tournamentId, nextWorkspace).then((res) => {
          if (!res.success) {
            handleBridgeFailure(res);
          }
        });
      }
      setScheduleWorkspaces((prev) => ({
        ...prev,
        [tournamentId]: nextWorkspace,
      }));
    },
    [adapterMode, handleBridgeFailure],
  );

  const runTournamentSchedule = useCallback(
    async (
      tournament: Tournament,
      venues: Venue[],
      rules: SchedulingRules,
    ): Promise<EngineResponse<ScheduleResponseData>> => {
      const service = getTournamentService(adapterMode);
      const response = await service.scheduleMatches({ tournament, venues, rules });
      if (response.success) {
        const nextWorkspace: TournamentScheduleWorkspace = {
          venues: structuredClone(venues),
          rules: structuredClone(rules),
          scheduleResult: structuredClone(response.data.scheduleResult),
          lastUpdatedAt: new Date().toISOString(),
        };
        setScheduleWorkspaces((prev) => ({
          ...prev,
          [tournament.tournamentId]: nextWorkspace,
        }));
      } else {
        handleBridgeFailure(response);
      }
      return response;
    },
    [adapterMode, handleBridgeFailure],
  );

  const selectedTournament =
    tournaments.find((t) => t.tournamentId === selectedTournamentId) ?? tournaments[0] ?? null;

  return (
    <TournamentContext.Provider
      value={{
        adapterMode,
        setAdapterMode,
        tournaments,
        selectedTournamentId,
        setSelectedTournamentId,
        selectedTournament,
        loading,
        error,
        bridgeHealth,
        checkingHealth,
        checkBridgeConnection,
        refreshTournaments,
        createTournament,
        updateTournament,
        deleteTournament,
        generateTournamentFixtures,
        generateTournamentNextRound,
        validateMatchScore,
        recordMatchResult,
        refreshTournamentStandings,
        scheduleWorkspaces,
        getTournamentScheduleWorkspace,
        saveTournamentScheduleWorkspace,
        runTournamentSchedule,
      }}
    >
      {children}
    </TournamentContext.Provider>
  );
}

export function useTournaments(): TournamentContextValue {
  const ctx = useContext(TournamentContext);
  if (!ctx) {
    throw new Error('useTournaments must be used within a TournamentProvider');
  }
  return ctx;
}
