import { SPORT_CAPABILITIES } from '../types/capabilities';
import type {
  TournamentScheduleWorkspace,
} from '../types/scheduling';
import type { ScoreValidationResult, SportConfiguration } from '../types/sports';
import type { Tournament } from '../types/tournament';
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
import {
  buildPreviewGroupKnockout,
  buildPreviewRoundRobinRounds,
  createEmptyStanding,
  generatePreviewTournamentFixtures,
} from '../utils/fixturePreview';
import { recordPreviewMatchResult } from '../utils/resultRecordingPreview';
import { validateSportScore } from '../utils/sportScoring';
import {
  createDefaultSchedulingRules,
  createDefaultVenuesForTournament,
  generatePreviewSchedule,
} from '../utils/schedulingPreview';
import {
  recomputeStandingsFromRounds,
  recomputeSwissStandings,
  sortStandingsList,
} from '../utils/standings';

/**
 * Sample preview dataset strictly mirroring C++ main.cpp & Python engine schemas.
 * Used ONLY by MockPreviewAdapter for frontend development & visual preview.
 */
const SAMPLE_PREVIEW_TOURNAMENTS: Tournament[] = [
  {
    tournamentId: 1,
    name: 'IEM Badminton Championship',
    sport: 'Badminton',
    category: "Men's Singles",
    status: 'ONGOING',
    rules: {
      format: 'SINGLE_ELIMINATION',
      matchFormat: 'BEST_OF_3',
      pointsPerGame: 21,
      winBy: 2,
      maximumPoints: 30,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 30,
      matchDurationMinutes: 45,
      tieBreakMethod: 'POINT_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: true,
      pointsForWin: 1,
      pointsForDraw: 0.5,
      pointsForLoss: 0,
    },
    participants: [
      { id: 101, name: 'Rahul', type: 'PLAYER', ranking: 1, rating: 1000, rankingValue: 1 },
      { id: 102, name: 'Amit', type: 'PLAYER', ranking: 2, rating: 900, rankingValue: 2 },
      { id: 103, name: 'Rohan', type: 'PLAYER', ranking: 3, rating: 800, rankingValue: 3 },
      { id: 104, name: 'Arjun', type: 'PLAYER', ranking: 4, rating: 700, rankingValue: 4 },
    ],
    rounds: [
      {
        roundId: 1,
        tournamentId: 1,
        roundNumber: 1,
        roundName: 'Round 1',
        bracketType: 'MAIN',
        matches: [
          {
            matchId: 1,
            roundId: 1,
            matchNumber: 1,
            participant1Id: 101,
            participant2Id: 104,
            sourceMatch1Id: -1,
            sourceMatch2Id: -1,
            winnerId: 101,
            loserId: 104,
            status: 'COMPLETED',
            bracketType: 'MAIN',
            winnerDestinationMatchId: 3,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: false,
            scoreData: { games: [{ score1: 21, score2: 18 }, { score1: 19, score2: 21 }, { score1: 21, score2: 16 }] },
          },
          {
            matchId: 2,
            roundId: 1,
            matchNumber: 2,
            participant1Id: 102,
            participant2Id: 103,
            sourceMatch1Id: -1,
            sourceMatch2Id: -1,
            winnerId: -1,
            loserId: -1,
            status: 'SCHEDULED',
            bracketType: 'MAIN',
            winnerDestinationMatchId: 3,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: false,
            scoreData: {},
          },
        ],
      },
      {
        roundId: 2,
        tournamentId: 1,
        roundNumber: 2,
        roundName: 'Final',
        bracketType: 'MAIN',
        matches: [
          {
            matchId: 3,
            roundId: 2,
            matchNumber: 1,
            participant1Id: 101,
            participant2Id: -1,
            sourceMatch1Id: 1,
            sourceMatch2Id: 2,
            winnerId: -1,
            loserId: -1,
            status: 'PENDING',
            bracketType: 'MAIN',
            winnerDestinationMatchId: -1,
            loserDestinationMatchId: -1,
            loserDestinationSlot: 1,
            isBye: false,
            scoreData: {},
          },
        ],
      },
    ],
    standings: [],
    groups: [],
  },
  {
    tournamentId: 2,
    name: 'SmartSports Club Cup',
    sport: 'Football',
    category: 'Open 11v11',
    status: 'ONGOING',
    rules: {
      format: 'GROUP_KNOCKOUT',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 99,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 120,
      matchDurationMinutes: 90,
      tieBreakMethod: 'POINT_DIFFERENCE',
      numberOfGroups: 2,
      qualifiersPerGroup: 2,
      swissRounds: 0,
      allowGrandFinalReset: false,
      pointsForWin: 3,
      pointsForDraw: 1,
      pointsForLoss: 0,
    },
    participants: [
      { id: 1, name: 'Apex FC', type: 'TEAM', memberIds: [11, 12], rankingValue: 0 },
      { id: 2, name: 'Blue Strikers', type: 'TEAM', memberIds: [13, 14], rankingValue: 0 },
      { id: 3, name: 'Metro United', type: 'TEAM', memberIds: [15, 16], rankingValue: 0 },
      { id: 4, name: 'Titan Rovers', type: 'TEAM', memberIds: [17, 18], rankingValue: 0 },
      { id: 5, name: 'Northside Athletic', type: 'TEAM', memberIds: [19, 20], rankingValue: 0 },
      { id: 6, name: 'Harbor City', type: 'TEAM', memberIds: [21, 22], rankingValue: 0 },
    ],
    rounds: [],
    standings: [],
    groups: [
      {
        groupId: 1,
        groupName: 'Group A',
        participants: [
          { id: 1, name: 'Apex FC', type: 'TEAM', memberIds: [11, 12], rankingValue: 0 },
          { id: 4, name: 'Titan Rovers', type: 'TEAM', memberIds: [17, 18], rankingValue: 0 },
          { id: 5, name: 'Northside Athletic', type: 'TEAM', memberIds: [19, 20], rankingValue: 0 },
        ],
        rounds: [
          {
            roundId: 1,
            tournamentId: 2,
            roundNumber: 1,
            roundName: 'Group A - Round 1',
            bracketType: 'GROUP_STAGE',
            matches: [
              {
                matchId: 1,
                roundId: 1,
                matchNumber: 1,
                participant1Id: 1,
                participant2Id: -1,
                sourceMatch1Id: -1,
                sourceMatch2Id: -1,
                winnerId: 1,
                loserId: -1,
                status: 'COMPLETED',
                bracketType: 'GROUP_STAGE',
                winnerDestinationMatchId: -1,
                loserDestinationMatchId: -1,
                loserDestinationSlot: 1,
                isBye: true,
                scoreData: {},
              },
              {
                matchId: 2,
                roundId: 1,
                matchNumber: 2,
                participant1Id: 4,
                participant2Id: 5,
                sourceMatch1Id: -1,
                sourceMatch2Id: -1,
                winnerId: -1,
                loserId: -1,
                status: 'SCHEDULED',
                bracketType: 'GROUP_STAGE',
                winnerDestinationMatchId: -1,
                loserDestinationMatchId: -1,
                loserDestinationSlot: 1,
                isBye: false,
                scoreData: {},
              },
            ],
          },
        ],
        standings: [
          {
            participantId: 1,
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
            byeCount: 1,
            buchholzScore: 0,
            sonnebornBergerScore: 0,
          },
          {
            participantId: 4,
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
          },
          {
            participantId: 5,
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
          },
        ],
      },
      {
        groupId: 2,
        groupName: 'Group B',
        participants: [
          { id: 2, name: 'Blue Strikers', type: 'TEAM', memberIds: [13, 14], rankingValue: 0 },
          { id: 3, name: 'Metro United', type: 'TEAM', memberIds: [15, 16], rankingValue: 0 },
          { id: 6, name: 'Harbor City', type: 'TEAM', memberIds: [21, 22], rankingValue: 0 },
        ],
        rounds: [],
        standings: [],
      },
    ],
  },
  {
    tournamentId: 3,
    name: 'Metro Grand Slam Open',
    sport: 'Tennis',
    category: 'Singles Pro',
    status: 'REGISTRATION_OPEN',
    rules: {
      format: 'DOUBLE_ELIMINATION',
      matchFormat: 'BEST_OF_3',
      pointsPerGame: 6,
      winBy: 2,
      maximumPoints: 7,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 60,
      matchDurationMinutes: 120,
      tieBreakMethod: 'GAME_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: true,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
    },
    participants: [
      { id: 301, name: 'Elena Vance', type: 'PLAYER', ranking: 1, rating: 1980, rankingValue: 1 },
      { id: 302, name: 'Sofia Chen', type: 'PLAYER', ranking: 2, rating: 1910, rankingValue: 2 },
      { id: 303, name: 'Maya Patel', type: 'PLAYER', ranking: 3, rating: 1840, rankingValue: 3 },
      { id: 304, name: 'Nora Lindqvist', type: 'PLAYER', ranking: 4, rating: 1790, rankingValue: 4 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  },
  {
    tournamentId: 4,
    name: 'Winter Swiss Hoops Classic',
    sport: 'Basketball',
    category: '5v5 Varsity',
    status: 'DRAFT',
    rules: {
      format: 'SWISS',
      matchFormat: 'BEST_OF_1',
      pointsPerGame: 1,
      winBy: 1,
      maximumPoints: 200,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 120,
      matchDurationMinutes: 80,
      tieBreakMethod: 'BUCHHOLZ',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 4,
      allowGrandFinalReset: false,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
    },
    participants: [
      { id: 401, name: 'Falcons', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 402, name: 'Vipers', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 403, name: 'Titans', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 404, name: 'Sharks', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 405, name: 'Wolves', type: 'TEAM', memberIds: [], rankingValue: 0 },
      { id: 406, name: 'Knights', type: 'TEAM', memberIds: [], rankingValue: 0 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  },
  {
    tournamentId: 5,
    name: 'Regional Table Tennis League',
    sport: 'Table Tennis',
    category: 'Open Singles',
    status: 'ONGOING',
    rules: {
      format: 'ROUND_ROBIN',
      matchFormat: 'BEST_OF_5',
      pointsPerGame: 11,
      winBy: 2,
      maximumPoints: 99,
      seedingMethod: 'RANKING',
      byePolicy: 'HIGHEST_SEEDS',
      restMinutes: 30,
      matchDurationMinutes: 45,
      tieBreakMethod: 'GAME_DIFFERENCE',
      numberOfGroups: 0,
      qualifiersPerGroup: 0,
      swissRounds: 0,
      allowGrandFinalReset: false,
      pointsForWin: 1,
      pointsForDraw: 0,
      pointsForLoss: 0,
      customRules: { fixtureOrigin: 'mock-preview' },
    },
    participants: [
      { id: 501, name: 'Karan Mehta', type: 'PLAYER', ranking: 1, rating: 1750, rankingValue: 1 },
      { id: 502, name: 'Ananya Sen', type: 'PLAYER', ranking: 2, rating: 1690, rankingValue: 2 },
      { id: 503, name: 'Devika Rao', type: 'PLAYER', ranking: 3, rating: 1620, rankingValue: 3 },
      { id: 504, name: 'Siddharth Bose', type: 'PLAYER', ranking: 4, rating: 1580, rankingValue: 4 },
      { id: 505, name: 'Ishaan Verma', type: 'PLAYER', ranking: 5, rating: 1520, rankingValue: 5 },
    ],
    rounds: [],
    standings: [],
    groups: [],
  },
];

function hydrateInitialSamples(): Tournament[] {
  const list = structuredClone(SAMPLE_PREVIEW_TOURNAMENTS);
  // Ensure Tournament #2 (GROUP_KNOCKOUT) has full consistent Group A & Group B rounds + standings
  const t2 = list.find((t) => t.tournamentId === 2);
  if (t2) {
    const gk = buildPreviewGroupKnockout(t2);
    if (!gk.error) {
      t2.groups = gk.groups;
      t2.rules.customRules = { ...(t2.rules.customRules ?? {}), fixtureOrigin: 'mock-preview' };
    }
  }
  // Ensure Tournament #5 (ROUND_ROBIN) has initial Round Robin fixtures & standings
  const t5 = list.find((t) => t.tournamentId === 5);
  if (t5) {
    t5.rounds = buildPreviewRoundRobinRounds(t5.participants, t5.tournamentId);
    t5.standings = t5.participants.map((p) => createEmptyStanding(p.id));
  }
  return list;
}

/**
 * Frontend-only preview adapter.
 * Holds sample tournaments in memory for UI development and explicitly marks every
 * response with `source: 'mock-preview'`. Never claims to be the C++ or Python engine.
 */
export class MockPreviewAdapter implements TournamentService {
  public readonly mode = 'mock-preview' as const;
  private tournaments: Tournament[] = hydrateInitialSamples();
  private scheduleWorkspaces = new Map<number, TournamentScheduleWorkspace>();

  private ensureWorkspace(tournament: Tournament): TournamentScheduleWorkspace {
    const existing = this.scheduleWorkspaces.get(tournament.tournamentId);
    if (existing) return existing;
    const defaultVenues = createDefaultVenuesForTournament(tournament);
    const created: TournamentScheduleWorkspace = {
      venues: defaultVenues,
      rules: createDefaultSchedulingRules(tournament, defaultVenues.length),
      scheduleResult: null,
      lastUpdatedAt: null,
    };
    this.scheduleWorkspaces.set(tournament.tournamentId, created);
    return created;
  }

  getScheduleWorkspace(tournament: Tournament): TournamentScheduleWorkspace {
    return structuredClone(this.ensureWorkspace(tournament));
  }

  saveScheduleWorkspace(
    tournamentId: number,
    workspace: TournamentScheduleWorkspace,
  ): TournamentScheduleWorkspace {
    const stored = structuredClone(workspace);
    this.scheduleWorkspaces.set(tournamentId, stored);
    return structuredClone(stored);
  }

  async checkHealth(): Promise<EngineResponse<BridgeHealthData>> {
    return {
      success: true,
      data: {
        status: 'preview-only',
        mode: 'mock-preview',
        cppEngine: { available: false, formats: [] },
        pythonEngine: { available: false, formats: [] },
        sportsCount: SPORT_CAPABILITIES.length,
        formats: [
          'SINGLE_ELIMINATION',
          'ROUND_ROBIN',
          'GROUP_KNOCKOUT',
          'DOUBLE_ELIMINATION',
          'SWISS',
        ],
      },
      source: 'mock-preview',
    };
  }

  async listTournaments(): Promise<EngineResponse<Tournament[]>> {
    return {
      success: true,
      data: structuredClone(this.tournaments),
      source: 'mock-preview',
    };
  }

  async createTournament(payload: CreateTournamentPayload): Promise<EngineResponse<Tournament>> {
    const maxId = this.tournaments.reduce((max, t) => Math.max(max, t.tournamentId), 0);
    const created: Tournament = {
      ...structuredClone(payload),
      tournamentId: maxId + 1,
      participants: payload.participants ? structuredClone(payload.participants) : [],
      rounds: [],
      standings: [],
      groups: [],
    };
    this.tournaments = [...this.tournaments, created];
    return {
      success: true,
      data: structuredClone(created),
      source: 'mock-preview',
    };
  }

  async updateTournament(tournament: Tournament): Promise<EngineResponse<Tournament>> {
    const idx = this.tournaments.findIndex((t) => t.tournamentId === tournament.tournamentId);
    if (idx === -1) {
      return {
        success: false,
        error: `Tournament #${tournament.tournamentId} not found in Mock Preview state.`,
        code: 'TOURNAMENT_NOT_FOUND',
        source: 'mock-preview',
      };
    }
    const nextCopy = structuredClone(tournament);
    // Keep standings synchronized if points or tieBreakMethod changed in settings
    if (nextCopy.rules.format === 'SWISS' && nextCopy.rounds.length > 0) {
      nextCopy.standings = recomputeSwissStandings(nextCopy);
    } else if (nextCopy.rules.format === 'ROUND_ROBIN' && nextCopy.rounds.length > 0) {
      nextCopy.standings = recomputeStandingsFromRounds(
        nextCopy.participants.map((p) => p.id),
        nextCopy.rounds,
        nextCopy.rules,
      );
    } else if (nextCopy.rules.format === 'GROUP_KNOCKOUT' && nextCopy.groups.length > 0) {
      nextCopy.groups = nextCopy.groups.map((g) => ({
        ...g,
        standings: recomputeStandingsFromRounds(
          g.participants.map((p) => p.id),
          g.rounds,
          nextCopy.rules,
        ),
      }));
    }

    this.tournaments = [
      ...this.tournaments.slice(0, idx),
      nextCopy,
      ...this.tournaments.slice(idx + 1),
    ];
    return {
      success: true,
      data: structuredClone(nextCopy),
      source: 'mock-preview',
    };
  }

  async listSports(): Promise<EngineResponse<SportConfiguration[]>> {
    return {
      success: true,
      data: structuredClone(SPORT_CAPABILITIES),
      source: 'mock-preview',
    };
  }

  async generateFixtures(req: GenerateFixturesRequest): Promise<EngineResponse<GenerateFixturesResponseData>> {
    const result = generatePreviewTournamentFixtures(req.tournament);
    if (result.error) {
      return {
        success: false,
        error: result.error,
        code: 'PREVIEW_GENERATION_ERROR',
        source: 'mock-preview',
      };
    }
    await this.updateTournament(result.tournament);
    return {
      success: true,
      data: {
        tournament: structuredClone(result.tournament),
        rounds: structuredClone(result.rounds),
      },
      source: 'mock-preview',
    };
  }

  async generateNextRound(_req: GenerateNextRoundRequest): Promise<EngineResponse<GenerateNextRoundResponseData>> {
    return {
      success: false,
      error:
        'Next-round pairing (Swiss score groups / Group-to-Knockout advancement) requires completed round results and live Python/C++ engine execution (FastAPI bridge).',
      code: 'REQUIRES_BACKEND_AND_COMPLETED_ROUND',
      source: 'mock-preview',
    };
  }

  async validateScore(req: ValidateScoreRequest): Promise<EngineResponse<ScoreValidationResult>> {
    const result = validateSportScore(
      req.sportName,
      req.participant1Id,
      req.participant2Id,
      req.scoreData,
      req.allowDraws,
    );
    if (!result.isValid) {
      return {
        success: false,
        error: result.errorMessage || 'Score validation failed.',
        code: 'SCORE_VALIDATION_FAILED',
        details: result.details,
        source: 'mock-preview',
      };
    }
    return {
      success: true,
      data: result,
      source: 'mock-preview',
    };
  }

  async recordResult(req: RecordResultRequest): Promise<EngineResponse<RecordResultResponseData>> {
    const outcome = recordPreviewMatchResult(
      req.tournament,
      req.matchId,
      req.scoreData ?? {},
    );
    if (!outcome.success || !outcome.tournament || !outcome.validation) {
      return {
        success: false,
        error: outcome.error || 'Failed to record match result in Mock Preview.',
        code: 'PREVIEW_RECORD_FAILED',
        source: 'mock-preview',
      };
    }
    await this.updateTournament(outcome.tournament);
    return {
      success: true,
      data: {
        recorded: true,
        matchId: req.matchId,
        winnerId: outcome.validation.winnerId,
        loserId: outcome.validation.loserId,
        isDraw: outcome.validation.isDraw,
        tournament: structuredClone(outcome.tournament),
      },
      source: 'mock-preview',
    };
  }

  async getStandings(req: StandingsRequest): Promise<EngineResponse<StandingsResponseData>> {
    const next = structuredClone(req.tournament);
    if (next.rules.format === 'SWISS' && next.rounds.length > 0) {
      next.standings = recomputeSwissStandings(next);
    } else if (next.rules.format === 'ROUND_ROBIN' && next.rounds.length > 0) {
      next.standings = recomputeStandingsFromRounds(
        next.participants.map((p) => p.id),
        next.rounds,
        next.rules,
      );
    } else if (next.rules.format === 'GROUP_KNOCKOUT') {
      next.groups = next.groups.map((g) => ({
        ...g,
        standings: recomputeStandingsFromRounds(
          g.participants.map((p) => p.id),
          g.rounds,
          next.rules,
        ),
      }));
    } else {
      next.standings = sortStandingsList(next.standings, next.rules.tieBreakMethod);
    }
    await this.updateTournament(next);
    return {
      success: true,
      data: {
        standings: structuredClone(next.standings),
        tournament: next,
      },
      source: 'mock-preview',
    };
  }

  async persistScheduleWorkspace(
    tournamentId: number,
    workspace: TournamentScheduleWorkspace,
  ): Promise<EngineResponse<TournamentScheduleWorkspace>> {
    const saved = this.saveScheduleWorkspace(tournamentId, workspace);
    return {
      success: true,
      data: saved,
      source: 'mock-preview',
    };
  }

  async listScheduleWorkspaces(): Promise<
    EngineResponse<Record<string, TournamentScheduleWorkspace>>
  > {
    const out: Record<string, TournamentScheduleWorkspace> = {};
    for (const [k, v] of this.scheduleWorkspaces.entries()) {
      out[String(k)] = structuredClone(v);
    }
    return {
      success: true,
      data: out,
      source: 'mock-preview',
    };
  }

  async deleteTournament(
    tournamentId: number,
  ): Promise<EngineResponse<{ deleted: boolean; tournamentId: number }>> {
    const existed = this.tournaments.some((t) => t.tournamentId === tournamentId);
    if (!existed) {
      return {
        success: false,
        error: `Tournament #${tournamentId} not found in Mock Preview state.`,
        code: 'TOURNAMENT_NOT_FOUND',
        source: 'mock-preview',
      };
    }
    this.tournaments = this.tournaments.filter((t) => t.tournamentId !== tournamentId);
    this.scheduleWorkspaces.delete(tournamentId);
    return {
      success: true,
      data: { deleted: true, tournamentId },
      source: 'mock-preview',
    };
  }

  async scheduleMatches(req: ScheduleRequest): Promise<EngineResponse<ScheduleResponseData>> {
    const outcome = generatePreviewSchedule(req.tournament, req.venues, req.rules);
    if (!outcome.ok) {
      return {
        success: false,
        error: outcome.error,
        code: 'SCHEDULING_VALIDATION_ERROR',
        source: 'mock-preview',
      };
    }

    this.scheduleWorkspaces.set(req.tournament.tournamentId, {
      venues: structuredClone(req.venues),
      rules: structuredClone(req.rules),
      scheduleResult: structuredClone(outcome.scheduleResult),
      lastUpdatedAt: new Date().toISOString(),
    });

    return {
      success: true,
      data: {
        scheduleResult: structuredClone(outcome.scheduleResult),
      },
      source: 'mock-preview',
    };
  }
}
