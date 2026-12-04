import type {
  DeferredMatchInfo,
  ScheduleConflictDetail,
  ScheduledMatch,
  ScheduleResult,
  SchedulingRules,
  TimeSlot,
  UnscheduledMatchInfo,
  Venue,
} from '../types/scheduling';
import type { Match, Tournament } from '../types/tournament';

const COMPLETED_STATUSES = new Set(['COMPLETED', 'FINISHED', 'DONE']);
const SKIP_STATUSES = new Set(['CANCELLED', 'WALKOVER']);

export interface CollectedScheduleMatch {
  match: Match;
  roundName: string;
  groupName?: string;
}

/** Normalize HH:MM or HH:MM:SS into HH:MM:SS. */
export function normalizeTimeString(value: string, fallback = '09:00:00'): string {
  const trimmed = value.trim();
  const match = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return fallback;
  const hh = Number(match[1]);
  const mm = Number(match[2]);
  const ss = Number(match[3] ?? '0');
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return fallback;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatTimeInput(value: string): string {
  const norm = normalizeTimeString(value, '09:00:00');
  return norm.slice(0, 5);
}

/** Parse YYYY-MM-DDTHH:MM[:SS] as local epoch milliseconds without UTC drift. */
export function parseLocalDateTimeMs(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const trimmed = iso.trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    const hour = Number(m[4]);
    const minute = Number(m[5]);
    const second = Number(m[6] ?? '0');
    const dt = new Date(year, month, day, hour, minute, second, 0);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    const dt = new Date(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 0, 0, 0, 0);
    return Number.isNaN(dt.getTime()) ? null : dt.getTime();
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getTime();
}

export function formatLocalDateTimeIso(ms: number): string {
  const dt = new Date(ms);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}:${ss}`;
}

export function extractDateKey(isoOrMs: string | number): string {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : parseLocalDateTimeMs(isoOrMs);
  if (ms === null) return '';
  const dt = new Date(ms);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export function extractTimeMinutesOfDay(ms: number): number {
  const dt = new Date(ms);
  return dt.getHours() * 60 + dt.getMinutes() + dt.getSeconds() / 60;
}

export function parseTimeToMinutes(timeStr: string): number | null {
  const m = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(timeStr.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  const ss = Number(m[3] ?? '0');
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) return null;
  return hh * 60 + mm + ss / 60;
}

export function combineDateKeyAndTimeMs(dateKey: string, timeStr: string): number {
  const [y, m, d] = dateKey.split('-').map(Number);
  const norm = normalizeTimeString(timeStr);
  const [hh, mm, ss] = norm.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, ss, 0).getTime();
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d + days, 0, 0, 0, 0);
  return extractDateKey(dt.getTime());
}

export function calendarDaysBetween(startMs: number, endMs: number): number {
  const s = new Date(startMs);
  const e = new Date(endMs);
  const sDay = new Date(s.getFullYear(), s.getMonth(), s.getDate()).getTime();
  const eDay = new Date(e.getFullYear(), e.getMonth(), e.getDate()).getTime();
  return Math.round((eDay - sDay) / 86_400_000);
}

export function createDefaultVenuesForTournament(tournament?: Tournament | null): Venue[] {
  const sport = tournament?.sport ?? 'Badminton';
  if (sport === 'Football' || sport === 'Cricket' || sport === 'Hockey') {
    return [
      {
        venueId: 1,
        name: `${sport} Main Pitch`,
        courtNumber: 1,
        dailyStartTime: '09:00:00',
        dailyEndTime: '18:00:00',
        maintenanceWindows: [],
      },
      {
        venueId: 2,
        name: `${sport} Field B`,
        courtNumber: 2,
        dailyStartTime: '09:00:00',
        dailyEndTime: '18:00:00',
        maintenanceWindows: [],
      },
    ];
  }
  return [
    {
      venueId: 1,
      name: `${sport} Center Court`,
      courtNumber: 1,
      dailyStartTime: '09:00:00',
      dailyEndTime: '18:00:00',
      maintenanceWindows: [],
    },
    {
      venueId: 2,
      name: `${sport} Court 2`,
      courtNumber: 2,
      dailyStartTime: '09:00:00',
      dailyEndTime: '18:00:00',
      maintenanceWindows: [],
    },
  ];
}

export function createDefaultSchedulingRules(
  tournament: Tournament,
  venueCount = 2,
): SchedulingRules {
  const startDateRaw =
    typeof tournament.rules.customRules?.startDate === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(tournament.rules.customRules.startDate)
      ? tournament.rules.customRules.startDate
      : extractDateKey(Date.now());

  return {
    matchDurationMinutes: Math.max(10, tournament.rules.matchDurationMinutes || 45),
    changeoverMinutes: 10,
    minRestMinutes: Math.max(0, tournament.rules.restMinutes ?? 30),
    tournamentStart: `${startDateRaw}T09:00:00`,
    tournamentEnd: null,
    dailyStartTime: '09:00:00',
    dailyEndTime: '18:00:00',
    maxParallelMatches: Math.max(1, venueCount),
    schedulingStrategy: 'PARALLEL',
    allowUnresolvedScheduling: true,
    allowMultiDay: true,
    maxDays: 30,
  };
}

export function validateVenue(
  venue: Venue,
  otherVenues: Venue[],
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!Number.isInteger(venue.venueId) || venue.venueId <= 0) {
    errors.push('Venue ID must be a positive whole number.');
  }
  if (otherVenues.some((v) => v.venueId === venue.venueId)) {
    errors.push(`Venue ID #${venue.venueId} is already in use.`);
  }
  if (!venue.name.trim()) {
    errors.push('Venue name is required.');
  }
  if (!Number.isInteger(venue.courtNumber) || venue.courtNumber < 1) {
    errors.push('Court number must be at least 1.');
  }
  const startMins = parseTimeToMinutes(venue.dailyStartTime);
  const endMins = parseTimeToMinutes(venue.dailyEndTime);
  if (startMins === null || endMins === null) {
    errors.push('Daily start and end times must use valid HH:MM format.');
  } else if (startMins >= endMins) {
    errors.push('Venue daily start time must be strictly before daily end time.');
  }
  for (let i = 0; i < venue.maintenanceWindows.length; i++) {
    const [rawStart, rawEnd] = venue.maintenanceWindows[i];
    const s = parseLocalDateTimeMs(rawStart);
    const e = parseLocalDateTimeMs(rawEnd);
    if (s === null || e === null) {
      errors.push(`Maintenance window #${i + 1} has an invalid date/time.`);
    } else if (e <= s) {
      errors.push(`Maintenance window #${i + 1} end time must be after start time.`);
    }
  }
  return { valid: errors.length === 0, errors };
}

export function validateSchedulingRules(rules: SchedulingRules): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (rules.matchDurationMinutes <= 0) {
    errors.push('Match duration must be greater than 0 minutes.');
  }
  if (rules.changeoverMinutes < 0) {
    errors.push('Changeover buffer minutes cannot be negative.');
  }
  if (rules.minRestMinutes < 0) {
    errors.push('Minimum participant rest minutes cannot be negative.');
  }
  const startMs = parseLocalDateTimeMs(rules.tournamentStart);
  if (startMs === null) {
    errors.push('Tournament start date & time must be set.');
  }
  const dailyStart = parseTimeToMinutes(rules.dailyStartTime);
  const dailyEnd = parseTimeToMinutes(rules.dailyEndTime);
  if (dailyStart === null || dailyEnd === null) {
    errors.push('Daily scheduling window times must be valid.');
  } else if (dailyStart >= dailyEnd) {
    errors.push('Daily start time must be before daily end time.');
  }
  if (rules.tournamentEnd) {
    const endMs = parseLocalDateTimeMs(rules.tournamentEnd);
    if (endMs === null) {
      errors.push('Tournament deadline has an invalid date/time.');
    } else if (startMs !== null && endMs <= startMs) {
      errors.push('Tournament end deadline must be strictly after tournament start.');
    }
  }
  if (!['SEQUENTIAL', 'PARALLEL', 'EARLIEST_AVAILABLE'].includes(rules.schedulingStrategy)) {
    errors.push(`Unknown scheduling strategy "${rules.schedulingStrategy}".`);
  }
  if (rules.maxParallelMatches < 1) {
    errors.push('Maximum parallel matches must be at least 1.');
  }
  if (rules.allowMultiDay && rules.maxDays < 1) {
    errors.push('Maximum days must be at least 1 when multi-day scheduling is enabled.');
  }
  return { valid: errors.length === 0, errors };
}

export function buildTimeSlotFromScheduledMatch(sm: ScheduledMatch): TimeSlot {
  return {
    startTime: sm.startTime,
    endTime: sm.endTime,
    venueId: sm.venueId,
    matchId: sm.matchId,
    durationMinutes: sm.durationMinutes,
  };
}

export function collectTournamentMatches(tournament: Tournament): CollectedScheduleMatch[] {
  const result: CollectedScheduleMatch[] = [];
  for (const r of tournament.rounds) {
    for (const m of r.matches) {
      result.push({ match: m, roundName: r.roundName });
    }
  }
  for (const g of tournament.groups) {
    for (const r of g.rounds) {
      for (const m of r.matches) {
        result.push({ match: m, roundName: r.roundName, groupName: g.groupName });
      }
    }
  }
  return result;
}

function getEffectiveDailyBoundsMinutes(
  venue: Venue,
  rules: SchedulingRules,
): { startMins: number; endMins: number } | null {
  const vStart = parseTimeToMinutes(venue.dailyStartTime);
  const vEnd = parseTimeToMinutes(venue.dailyEndTime);
  const rStart = parseTimeToMinutes(rules.dailyStartTime);
  const rEnd = parseTimeToMinutes(rules.dailyEndTime);
  if (vStart === null || vEnd === null || rStart === null || rEnd === null) return null;
  const startMins = Math.max(vStart, rStart);
  const endMins = Math.min(vEnd, rEnd);
  return startMins < endMins ? { startMins, endMins } : null;
}

export function computeVenueUtilization(
  venues: Venue[],
  scheduledMatches: ScheduledMatch[],
): Record<string, number> {
  const utilization: Record<string, number> = {};
  if (venues.length === 0) return utilization;

  if (scheduledMatches.length === 0) {
    for (const v of venues) {
      utilization[String(v.venueId)] = 0;
    }
    return utilization;
  }

  let minStart = Infinity;
  let maxEnd = -Infinity;
  for (const sm of scheduledMatches) {
    const s = parseLocalDateTimeMs(sm.startTime);
    const e = parseLocalDateTimeMs(sm.endTime);
    if (s !== null && s < minStart) minStart = s;
    if (e !== null && e > maxEnd) maxEnd = e;
  }

  const days =
    minStart < Infinity && maxEnd > -Infinity
      ? Math.max(1, calendarDaysBetween(minStart, maxEnd) + 1)
      : 1;

  for (const venue of venues) {
    const vStart = parseTimeToMinutes(venue.dailyStartTime) ?? 0;
    const vEnd = parseTimeToMinutes(venue.dailyEndTime) ?? 0;
    const dailyMins = Math.max(0, vEnd - vStart);
    const totalCapacity = dailyMins * days;
    const booked = scheduledMatches
      .filter((sm) => sm.venueId === venue.venueId)
      .reduce((sum, sm) => sum + sm.durationMinutes, 0);
    utilization[String(venue.venueId)] =
      totalCapacity > 0 ? Math.round((booked / totalCapacity) * 10000) / 100 : 0;
  }

  return utilization;
}

export function detectScheduleConflicts(
  scheduledMatches: ScheduledMatch[],
  venues: Venue[],
  rules: SchedulingRules,
): {
  conflictDetails: ScheduleConflictDetail[];
  conflictMessages: string[];
  conflictingMatchIds: Set<number>;
} {
  const details: ScheduleConflictDetail[] = [];
  const conflictingMatchIds = new Set<number>();
  const venueMap = new Map<number, Venue>(venues.map((v) => [v.venueId, v]));

  const changeoverMs = Math.max(0, rules.changeoverMinutes) * 60_000;
  const restMs = Math.max(0, rules.minRestMinutes) * 60_000;
  const tourStartMs = parseLocalDateTimeMs(rules.tournamentStart);
  const tourEndMs = parseLocalDateTimeMs(rules.tournamentEnd);
  const startDateKey = tourStartMs !== null ? extractDateKey(tourStartMs) : null;

  interface ParsedEntry {
    sm: ScheduledMatch;
    startMs: number;
    endMs: number;
  }

  const entries: ParsedEntry[] = [];
  for (const sm of scheduledMatches) {
    const s = parseLocalDateTimeMs(sm.startTime);
    const e = parseLocalDateTimeMs(sm.endTime);
    if (s === null || e === null || e <= s) {
      details.push({
        type: 'OPERATING_HOURS',
        matchIds: [sm.matchId],
        venueId: sm.venueId,
        message: `Match #${sm.matchId} has an invalid time interval (${sm.startTime} - ${sm.endTime}).`,
      });
      conflictingMatchIds.add(sm.matchId);
      continue;
    }
    entries.push({ sm, startMs: s, endMs: e });
  }

  // Per-match boundary checks
  for (const { sm, startMs, endMs } of entries) {
    const venue = venueMap.get(sm.venueId);
    if (!venue) {
      details.push({
        type: 'OPERATING_HOURS',
        matchIds: [sm.matchId],
        venueId: sm.venueId,
        message: `Match #${sm.matchId} references unknown Venue #${sm.venueId}.`,
      });
      conflictingMatchIds.add(sm.matchId);
      continue;
    }

    const startDay = extractDateKey(startMs);
    const endDay = extractDateKey(endMs);
    const sMins = extractTimeMinutesOfDay(startMs);
    const eMins = extractTimeMinutesOfDay(endMs);
    const vStart = parseTimeToMinutes(venue.dailyStartTime) ?? 0;
    const vEnd = parseTimeToMinutes(venue.dailyEndTime) ?? 24 * 60;
    const rStart = parseTimeToMinutes(rules.dailyStartTime) ?? 0;
    const rEnd = parseTimeToMinutes(rules.dailyEndTime) ?? 24 * 60;

    if (startDay !== endDay || sMins < Math.max(vStart, rStart) || eMins > Math.min(vEnd, rEnd)) {
      details.push({
        type: 'OPERATING_HOURS',
        matchIds: [sm.matchId],
        venueId: venue.venueId,
        message: `Match #${sm.matchId} on ${venue.name} falls outside operating hours (${formatTimeInput(venue.dailyStartTime)}–${formatTimeInput(venue.dailyEndTime)} / rule ${formatTimeInput(rules.dailyStartTime)}–${formatTimeInput(rules.dailyEndTime)}).`,
      });
      conflictingMatchIds.add(sm.matchId);
    }

    if (tourStartMs !== null && startMs < tourStartMs) {
      details.push({
        type: 'OPERATING_HOURS',
        matchIds: [sm.matchId],
        venueId: venue.venueId,
        message: `Match #${sm.matchId} starts before tournament start (${rules.tournamentStart}).`,
      });
      conflictingMatchIds.add(sm.matchId);
    }

    if (tourEndMs !== null && endMs > tourEndMs) {
      details.push({
        type: 'DEADLINE_EXCEEDED',
        matchIds: [sm.matchId],
        venueId: venue.venueId,
        message: `Match #${sm.matchId} finishes after tournament deadline (${rules.tournamentEnd}).`,
      });
      conflictingMatchIds.add(sm.matchId);
    }

    if (!rules.allowMultiDay && startDateKey && startDay !== startDateKey) {
      details.push({
        type: 'MULTI_DAY_DISABLED',
        matchIds: [sm.matchId],
        venueId: venue.venueId,
        message: `Match #${sm.matchId} is scheduled on ${startDay}, but multi-day scheduling is disabled.`,
      });
      conflictingMatchIds.add(sm.matchId);
    }

    for (const [rawMStart, rawMEnd] of venue.maintenanceWindows) {
      const mStart = parseLocalDateTimeMs(rawMStart);
      const mEnd = parseLocalDateTimeMs(rawMEnd);
      if (mStart !== null && mEnd !== null && startMs < mEnd && endMs > mStart) {
        details.push({
          type: 'MAINTENANCE_WINDOW',
          matchIds: [sm.matchId],
          venueId: venue.venueId,
          message: `Match #${sm.matchId} overlaps maintenance window on ${venue.name} (${rawMStart} to ${rawMEnd}).`,
        });
        conflictingMatchIds.add(sm.matchId);
      }
    }
  }

  // Pairwise venue & participant conflict checks
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const a = entries[i];
      const b = entries[j];

      // 1. Venue booking overlap & changeover buffer
      if (a.sm.venueId === b.sm.venueId) {
        const directOverlap = a.startMs < b.endMs && a.endMs > b.startMs;
        const bufferOverlap =
          !directOverlap &&
          changeoverMs > 0 &&
          a.startMs < b.endMs + changeoverMs &&
          a.endMs > b.startMs - changeoverMs;

        if (directOverlap) {
          details.push({
            type: 'VENUE_OVERLAP',
            matchIds: [a.sm.matchId, b.sm.matchId],
            venueId: a.sm.venueId,
            message: `Venue overlap on ${a.sm.venueName}: Match #${a.sm.matchId} and Match #${b.sm.matchId} overlap in time.`,
          });
          conflictingMatchIds.add(a.sm.matchId);
          conflictingMatchIds.add(b.sm.matchId);
        } else if (bufferOverlap) {
          details.push({
            type: 'CHANGEOVER_VIOLATION',
            matchIds: [a.sm.matchId, b.sm.matchId],
            venueId: a.sm.venueId,
            message: `Venue changeover violation on ${a.sm.venueName}: Match #${a.sm.matchId} and Match #${b.sm.matchId} have less than ${rules.changeoverMinutes}m changeover buffer.`,
          });
          conflictingMatchIds.add(a.sm.matchId);
          conflictingMatchIds.add(b.sm.matchId);
        }
      }

      // 2. Participant double-booking & rest check
      const sharedParticipants = [a.sm.participant1Id, a.sm.participant2Id].filter(
        (pid) => pid > 0 && (pid === b.sm.participant1Id || pid === b.sm.participant2Id),
      );
      for (const pid of sharedParticipants) {
        const directOverlap = a.startMs < b.endMs && a.endMs > b.startMs;
        const restViolation =
          !directOverlap &&
          restMs > 0 &&
          a.startMs < b.endMs + restMs &&
          a.endMs > b.startMs - restMs;

        if (directOverlap) {
          details.push({
            type: 'PARTICIPANT_OVERLAP',
            matchIds: [a.sm.matchId, b.sm.matchId],
            participantId: pid,
            message: `Participant conflict (#${pid}): Match #${a.sm.matchId} and Match #${b.sm.matchId} overlap simultaneously.`,
          });
          conflictingMatchIds.add(a.sm.matchId);
          conflictingMatchIds.add(b.sm.matchId);
        } else if (restViolation) {
          details.push({
            type: 'REST_VIOLATION',
            matchIds: [a.sm.matchId, b.sm.matchId],
            participantId: pid,
            message: `Participant rest violation (#${pid}): Less than ${rules.minRestMinutes}m rest between Match #${a.sm.matchId} and Match #${b.sm.matchId}.`,
          });
          conflictingMatchIds.add(a.sm.matchId);
          conflictingMatchIds.add(b.sm.matchId);
        }
      }
    }
  }

  // 3. Max parallel matches check
  if (rules.maxParallelMatches > 0 && entries.length > rules.maxParallelMatches) {
    const boundaries = Array.from(new Set(entries.map((e) => e.startMs))).sort((a, b) => a - b);
    for (const point of boundaries) {
      const concurrent = entries.filter((e) => e.startMs <= point && e.endMs > point);
      if (concurrent.length > rules.maxParallelMatches) {
        const ids = concurrent.map((c) => c.sm.matchId);
        details.push({
          type: 'MAX_PARALLEL_EXCEEDED',
          matchIds: ids,
          message: `${concurrent.length} matches run simultaneously at ${formatLocalDateTimeIso(point)}, exceeding maxParallelMatches (${rules.maxParallelMatches}).`,
        });
        for (const id of ids) conflictingMatchIds.add(id);
      }
    }
  }

  return {
    conflictDetails: details,
    conflictMessages: details.map((d) => d.message),
    conflictingMatchIds,
  };
}

export function recalculateScheduleResultMetrics(
  scheduledMatches: ScheduledMatch[],
  unscheduledMatches: UnscheduledMatchInfo[],
  deferredMatches: DeferredMatchInfo[],
  venues: Venue[],
  rules: SchedulingRules,
  extraConflicts: string[] = [],
): ScheduleResult {
  const sortedScheduled = [...scheduledMatches].sort(
    (a, b) =>
      (parseLocalDateTimeMs(a.startTime) ?? 0) - (parseLocalDateTimeMs(b.startTime) ?? 0) ||
      a.venueId - b.venueId ||
      a.matchId - b.matchId,
  );

  const conflictReport = detectScheduleConflicts(sortedScheduled, venues, rules);
  const startMsList = sortedScheduled
    .map((m) => parseLocalDateTimeMs(m.startTime))
    .filter((x): x is number => x !== null);
  const endMsList = sortedScheduled
    .map((m) => parseLocalDateTimeMs(m.endTime))
    .filter((x): x is number => x !== null);

  const minStart = startMsList.length > 0 ? Math.min(...startMsList) : null;
  const maxEnd = endMsList.length > 0 ? Math.max(...endMsList) : null;
  const totalDurationMinutes =
    minStart !== null && maxEnd !== null ? Math.max(0, Math.floor((maxEnd - minStart) / 60_000)) : 0;

  return {
    scheduledMatches: sortedScheduled,
    unscheduledMatches,
    deferredMatches,
    conflicts: [...extraConflicts, ...conflictReport.conflictMessages],
    totalDurationMinutes,
    venueUtilization: computeVenueUtilization(venues, sortedScheduled),
    startTime: minStart !== null ? formatLocalDateTimeIso(minStart) : null,
    endTime: maxEnd !== null ? formatLocalDateTimeIso(maxEnd) : null,
  };
}

export function updateScheduledMatchAssignment(
  currentResult: ScheduleResult,
  updatedMatch: ScheduledMatch,
  venues: Venue[],
  rules: SchedulingRules,
): ScheduleResult {
  const targetVenue = venues.find((v) => v.venueId === updatedMatch.venueId);
  const normalized: ScheduledMatch = {
    ...updatedMatch,
    venueName: targetVenue?.name ?? updatedMatch.venueName,
  };

  const exists = currentResult.scheduledMatches.some((sm) => sm.matchId === normalized.matchId);
  const nextScheduled = exists
    ? currentResult.scheduledMatches.map((sm) =>
        sm.matchId === normalized.matchId ? normalized : sm,
      )
    : [...currentResult.scheduledMatches, normalized];

  const nextUnscheduled = currentResult.unscheduledMatches.filter(
    (um) => um.matchId !== normalized.matchId,
  );

  return recalculateScheduleResultMetrics(
    nextScheduled,
    nextUnscheduled,
    currentResult.deferredMatches,
    venues,
    rules,
  );
}

export function removeScheduledMatchAssignment(
  currentResult: ScheduleResult,
  matchId: number,
  venues: Venue[],
  rules: SchedulingRules,
): ScheduleResult {
  const removed = currentResult.scheduledMatches.find((sm) => sm.matchId === matchId);
  if (!removed) return currentResult;

  const nextScheduled = currentResult.scheduledMatches.filter((sm) => sm.matchId !== matchId);
  const nextUnscheduled: UnscheduledMatchInfo[] = [
    ...currentResult.unscheduledMatches.filter((u) => u.matchId !== matchId),
    {
      matchId: removed.matchId,
      roundId: removed.roundId,
      participant1Id: removed.participant1Id,
      participant2Id: removed.participant2Id,
      reason: 'manually_unassigned',
    },
  ];

  return recalculateScheduleResultMetrics(
    nextScheduled,
    nextUnscheduled,
    currentResult.deferredMatches,
    venues,
    rules,
  );
}

/**
 * Frontend Mock Preview scheduler mirroring python_engine/scheduling/match_scheduler.py.
 */
export function generatePreviewSchedule(
  tournament: Tournament,
  venues: Venue[],
  rules: SchedulingRules,
): { ok: true; scheduleResult: ScheduleResult } | { ok: false; error: string } {
  const ruleValidation = validateSchedulingRules(rules);
  if (!ruleValidation.valid) {
    return { ok: false, error: ruleValidation.errors.join(' ') };
  }

  for (let i = 0; i < venues.length; i++) {
    const others = venues.filter((_, idx) => idx !== i);
    const vCheck = validateVenue(venues[i], others);
    if (!vCheck.valid) {
      return { ok: false, error: `Venue "${venues[i].name}": ${vCheck.errors.join(' ')}` };
    }
  }

  if (venues.length === 0) {
    return {
      ok: true,
      scheduleResult: {
        scheduledMatches: [],
        unscheduledMatches: [],
        deferredMatches: [],
        conflicts: ['No venues provided. Cannot schedule any matches.'],
        totalDurationMinutes: 0,
        venueUtilization: {},
        startTime: null,
        endTime: null,
      },
    };
  }

  const collected = collectTournamentMatches(tournament);
  const completedIds = new Set<number>(
    collected
      .filter((c) => COMPLETED_STATUSES.has(c.match.status.toUpperCase()))
      .map((c) => c.match.matchId),
  );

  const venueSlots = new Map<number, TimeSlot[]>(venues.map((v) => [v.venueId, []]));
  const participantIntervals = new Map<number, Array<[number, number]>>();
  const participantLastEnd = new Map<number, number>();
  const globalBookedIntervals: Array<[number, number]> = [];

  const scheduled: ScheduledMatch[] = [];
  const unscheduled: UnscheduledMatchInfo[] = [];
  const deferred: DeferredMatchInfo[] = [];
  const conflicts: string[] = [];

  const durationMs = rules.matchDurationMinutes * 60_000;
  const changeoverMs = rules.changeoverMinutes * 60_000;
  const restMs = rules.minRestMinutes * 60_000;
  const tourStartMs = parseLocalDateTimeMs(rules.tournamentStart)!;
  const tourEndMs = parseLocalDateTimeMs(rules.tournamentEnd);

  function participantEarliestStart(pid: number): number {
    if (pid <= 0) return tourStartMs;
    const last = participantLastEnd.get(pid);
    return last !== undefined ? last + restMs : tourStartMs;
  }

  function recordParticipantInterval(pid: number, startMs: number, endMs: number): void {
    if (pid <= 0) return;
    const list = participantIntervals.get(pid) ?? [];
    list.push([startMs, endMs]);
    participantIntervals.set(pid, list);
    const prev = participantLastEnd.get(pid);
    if (prev === undefined || endMs > prev) {
      participantLastEnd.set(pid, endMs);
    }
  }

  function findNextSlot(match: Match, venue: Venue): number | null {
    const p1 = match.participant1Id;
    const p2 = match.participant2Id;
    const bounds = getEffectiveDailyBoundsMinutes(venue, rules);
    if (!bounds) return null;

    let candidate = Math.max(
      tourStartMs,
      participantEarliestStart(p1),
      participantEarliestStart(p2),
    );

    const maxDays = rules.allowMultiDay ? rules.maxDays : 1;
    const baseDateKey = extractDateKey(candidate);

    for (let dayOffset = 0; dayOffset < maxDays; dayOffset++) {
      const currentDateKey = dayOffset === 0 ? baseDateKey : addDaysToDateKey(baseDateKey, dayOffset);
      const startTimeStr = `${String(Math.floor(bounds.startMins / 60)).padStart(2, '0')}:${String(Math.floor(bounds.startMins % 60)).padStart(2, '0')}:00`;
      const endTimeStr = `${String(Math.floor(bounds.endMins / 60)).padStart(2, '0')}:${String(Math.floor(bounds.endMins % 60)).padStart(2, '0')}:00`;

      let dayOpen = combineDateKeyAndTimeMs(currentDateKey, startTimeStr);
      if (currentDateKey === extractDateKey(tourStartMs) && dayOpen < tourStartMs) {
        dayOpen = tourStartMs;
      }
      if (dayOffset > 0) {
        candidate = Math.max(
          candidate,
          dayOpen,
          participantEarliestStart(p1),
          participantEarliestStart(p2),
        );
      } else if (candidate < dayOpen) {
        candidate = Math.max(
          dayOpen,
          participantEarliestStart(p1),
          participantEarliestStart(p2),
        );
      }

      const dayClose = combineDateKeyAndTimeMs(currentDateKey, endTimeStr);
      let steps = 0;

      while (candidate + durationMs <= dayClose && steps < 300) {
        steps++;
        const candEnd = candidate + durationMs;

        if (tourEndMs !== null && candEnd > tourEndMs) {
          return null;
        }

        // 1. Maintenance check
        let pushedByConstraint = false;
        for (const [rawMs, rawMe] of venue.maintenanceWindows) {
          const mStart = parseLocalDateTimeMs(rawMs);
          const mEnd = parseLocalDateTimeMs(rawMe);
          if (mStart !== null && mEnd !== null && candidate < mEnd && candEnd > mStart) {
            candidate = mEnd;
            pushedByConstraint = true;
            break;
          }
        }
        if (pushedByConstraint) continue;

        // 2. Venue booking + changeover check
        const slots = venueSlots.get(venue.venueId) ?? [];
        for (const slot of slots) {
          const sStart = parseLocalDateTimeMs(slot.startTime)! - changeoverMs;
          const sEnd = parseLocalDateTimeMs(slot.endTime)! + changeoverMs;
          if (candidate < sEnd && candEnd > sStart) {
            candidate = sEnd;
            pushedByConstraint = true;
            break;
          }
        }
        if (pushedByConstraint) continue;

        // 3. Participant 1 & 2 rest checks
        for (const pid of [p1, p2]) {
          if (pid <= 0) continue;
          const pIntervals = participantIntervals.get(pid) ?? [];
          for (const [pStart, pEnd] of pIntervals) {
            const forbiddenStart = pStart - restMs;
            const forbiddenEnd = pEnd + restMs;
            if (candidate < forbiddenEnd && candEnd > forbiddenStart) {
              candidate = Math.max(forbiddenEnd, combineDateKeyAndTimeMs(extractDateKey(forbiddenEnd), startTimeStr));
              pushedByConstraint = true;
              break;
            }
          }
          if (pushedByConstraint) break;
        }
        if (pushedByConstraint) continue;

        // 4. Global maxParallelMatches cap
        const overlappingEnds = globalBookedIntervals
          .filter(([gStart, gEnd]) => candidate < gEnd && candEnd > gStart)
          .map(([, gEnd]) => gEnd);
        if (overlappingEnds.length >= rules.maxParallelMatches) {
          candidate = Math.min(...overlappingEnds);
          continue;
        }

        return candidate;
      }

      if (!rules.allowMultiDay) break;
      const nextDayOpen = combineDateKeyAndTimeMs(
        addDaysToDateKey(currentDateKey, 1),
        `${String(Math.floor(bounds.startMins / 60)).padStart(2, '0')}:${String(Math.floor(bounds.startMins % 60)).padStart(2, '0')}:00`,
      );
      if (tourEndMs !== null && nextDayOpen >= tourEndMs) break;
    }

    return null;
  }

  for (const { match } of collected) {
    if (match.isBye) continue;
    if (SKIP_STATUSES.has(match.status.toUpperCase())) continue;

    if (match.bracketType.toUpperCase().includes('RESET_FINAL')) {
      deferred.push({
        matchId: match.matchId,
        roundId: match.roundId,
        bracketType: match.bracketType,
        reason: 'conditional_or_unknown_participants',
      });
      continue;
    }

    const dep1Ok = match.sourceMatch1Id === -1 || completedIds.has(match.sourceMatch1Id);
    const dep2Ok = match.sourceMatch2Id === -1 || completedIds.has(match.sourceMatch2Id);

    if (!dep1Ok || !dep2Ok || match.participant1Id === -1 || match.participant2Id === -1) {
      unscheduled.push({
        matchId: match.matchId,
        roundId: match.roundId,
        participant1Id: match.participant1Id,
        participant2Id: match.participant2Id,
        reason: 'dependency_unmet_or_no_slot',
      });
      if (!rules.allowUnresolvedScheduling) {
        conflicts.push(
          `Match #${match.matchId} cannot be scheduled yet: unmet source dependencies or TBD participant (allowUnresolvedScheduling=false).`,
        );
      }
      continue;
    }

    let chosenVenue: Venue | null = null;
    let chosenStart: number | null = null;

    const candidateVenues = rules.schedulingStrategy === 'SEQUENTIAL' ? [venues[0]] : venues;
    for (const v of candidateVenues) {
      const start = findNextSlot(match, v);
      if (start === null) continue;
      if (chosenStart === null || start < chosenStart) {
        chosenStart = start;
        chosenVenue = v;
      } else if (start === chosenStart && chosenVenue !== null) {
        const loadCurr = (venueSlots.get(v.venueId) ?? []).reduce((s, x) => s + x.durationMinutes, 0);
        const loadBest = (venueSlots.get(chosenVenue.venueId) ?? []).reduce(
          (s, x) => s + x.durationMinutes,
          0,
        );
        if (loadCurr < loadBest || (loadCurr === loadBest && v.venueId < chosenVenue.venueId)) {
          chosenVenue = v;
        }
      }
    }

    if (chosenVenue === null || chosenStart === null) {
      conflicts.push(
        `Match #${match.matchId} (Participant ${match.participant1Id} vs Participant ${match.participant2Id}): Could not find a valid time slot within venue operating hours, maintenance windows, or participant rest constraints.`,
      );
      unscheduled.push({
        matchId: match.matchId,
        roundId: match.roundId,
        participant1Id: match.participant1Id,
        participant2Id: match.participant2Id,
        reason: 'dependency_unmet_or_no_slot',
      });
      continue;
    }

    const endMs = chosenStart + durationMs;
    const sm: ScheduledMatch = {
      matchId: match.matchId,
      roundId: match.roundId,
      venueId: chosenVenue.venueId,
      venueName: chosenVenue.name,
      startTime: formatLocalDateTimeIso(chosenStart),
      endTime: formatLocalDateTimeIso(endMs),
      durationMinutes: rules.matchDurationMinutes,
      participant1Id: match.participant1Id,
      participant2Id: match.participant2Id,
      status: 'SCHEDULED',
    };

    scheduled.push(sm);
    venueSlots.get(chosenVenue.venueId)!.push(buildTimeSlotFromScheduledMatch(sm));
    globalBookedIntervals.push([chosenStart, endMs]);
    recordParticipantInterval(match.participant1Id, chosenStart, endMs);
    recordParticipantInterval(match.participant2Id, chosenStart, endMs);
  }

  return {
    ok: true,
    scheduleResult: recalculateScheduleResultMetrics(
      scheduled,
      unscheduled,
      deferred,
      venues,
      rules,
      conflicts,
    ),
  };
}
