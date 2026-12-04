import type { SchedulingStrategy } from './enums';

export interface Venue {
  venueId: number;
  name: string;
  courtNumber: number;
  dailyStartTime: string;
  dailyEndTime: string;
  maintenanceWindows: Array<[string, string]>;
}

export interface SchedulingRules {
  matchDurationMinutes: number;
  changeoverMinutes: number;
  minRestMinutes: number;
  tournamentStart: string | null;
  tournamentEnd: string | null;
  dailyStartTime: string;
  dailyEndTime: string;
  maxParallelMatches: number;
  schedulingStrategy: SchedulingStrategy;
  allowUnresolvedScheduling: boolean;
  allowMultiDay: boolean;
  maxDays: number;
}

export interface ScheduledMatch {
  matchId: number;
  roundId: number;
  venueId: number;
  venueName: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  participant1Id: number;
  participant2Id: number;
  status: string;
}

export interface UnscheduledMatchInfo {
  matchId: number;
  roundId: number;
  participant1Id: number;
  participant2Id: number;
  reason: string;
}

export interface DeferredMatchInfo {
  matchId: number;
  roundId: number;
  bracketType: string;
  reason: string;
}

export interface TimeSlot {
  startTime: string;
  endTime: string;
  venueId: number;
  matchId: number | null;
  durationMinutes: number;
}

export type Timeslot = TimeSlot;

export interface ScheduleConflictDetail {
  type:
    | 'VENUE_OVERLAP'
    | 'CHANGEOVER_VIOLATION'
    | 'PARTICIPANT_OVERLAP'
    | 'REST_VIOLATION'
    | 'MAINTENANCE_WINDOW'
    | 'OPERATING_HOURS'
    | 'DEADLINE_EXCEEDED'
    | 'MULTI_DAY_DISABLED'
    | 'MAX_PARALLEL_EXCEEDED'
    | 'UNRESOLVED_MATCH'
    | 'NO_VENUES';
  matchIds: number[];
  venueId?: number;
  participantId?: number;
  message: string;
}

export interface TournamentScheduleWorkspace {
  venues: Venue[];
  rules: SchedulingRules;
  scheduleResult: ScheduleResult | null;
  lastUpdatedAt: string | null;
}

export interface ScheduleResult {
  scheduledMatches: ScheduledMatch[];
  unscheduledMatches: UnscheduledMatchInfo[];
  deferredMatches: DeferredMatchInfo[];
  conflicts: string[];
  totalDurationMinutes: number;
  venueUtilization: Record<string, number>;
  startTime: string | null;
  endTime: string | null;
}
