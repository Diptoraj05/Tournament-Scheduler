import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Edit3,
  LayoutGrid,
  List,
  MapPin,
  PlusCircle,
  Trash2,
} from 'lucide-react';
import type {
  ScheduledMatch,
  ScheduleResult,
  SchedulingRules,
  UnscheduledMatchInfo,
  Venue,
} from '../../types/scheduling';
import type { Participant } from '../../types/tournament';
import {
  detectScheduleConflicts,
  extractDateKey,
  formatLocalDateTimeIso,
  parseLocalDateTimeMs,
} from '../../utils/schedulingPreview';

interface ScheduleTimelineViewProps {
  scheduleResult: ScheduleResult;
  venues: Venue[];
  rules: SchedulingRules;
  participants: Participant[];
  matchLabelMap: Map<number, string>;
  onUpdateAssignment: (updated: ScheduledMatch) => void;
  onRemoveAssignment: (matchId: number) => void;
}

interface AssignmentDraft {
  matchId: number;
  roundId: number;
  participant1Id: number;
  participant2Id: number;
  status: string;
  venueId: number;
  startTimeInput: string;
  durationMinutes: number;
}

function toLocalInput(iso: string): string {
  const m = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2})/.exec(iso);
  return m ? m[1].replace(' ', 'T') : '';
}

function formatClock(iso: string): string {
  const m = /[T ](\d{2}:\d{2})/.exec(iso);
  return m ? m[1] : iso;
}

export function ScheduleTimelineView({
  scheduleResult,
  venues,
  rules,
  participants,
  matchLabelMap,
  onUpdateAssignment,
  onRemoveAssignment,
}: ScheduleTimelineViewProps) {
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [venueFilter, setVenueFilter] = useState<string>('ALL');
  const [viewMode, setViewMode] = useState<'timeline' | 'table'>('timeline');
  const [editingDraft, setEditingDraft] = useState<AssignmentDraft | null>(null);

  const participantNames = useMemo(() => {
    const map = new Map<number, string>();
    for (const p of participants) {
      map.set(p.id, p.name);
    }
    return map;
  }, [participants]);

  const getParticipantName = (id: number) =>
    id === -1 ? 'TBD' : participantNames.get(id) ?? `Participant #${id}`;

  const conflictReport = useMemo(
    () => detectScheduleConflicts(scheduleResult.scheduledMatches, venues, rules),
    [scheduleResult.scheduledMatches, venues, rules],
  );

  const availableDates = useMemo(() => {
    const set = new Set<string>();
    for (const sm of scheduleResult.scheduledMatches) {
      const k = extractDateKey(sm.startTime);
      if (k) set.add(k);
    }
    return Array.from(set).sort();
  }, [scheduleResult.scheduledMatches]);

  const filteredScheduled = useMemo(() => {
    return scheduleResult.scheduledMatches.filter((sm) => {
      const dateOk = dateFilter === 'ALL' || extractDateKey(sm.startTime) === dateFilter;
      const venueOk = venueFilter === 'ALL' || String(sm.venueId) === venueFilter;
      return dateOk && venueOk;
    });
  }, [scheduleResult.scheduledMatches, dateFilter, venueFilter]);

  const groupedByDateAndVenue = useMemo(() => {
    const dates = dateFilter === 'ALL' ? availableDates : availableDates.filter((d) => d === dateFilter);
    return dates.map((dateKey) => {
      const visibleVenues =
        venueFilter === 'ALL' ? venues : venues.filter((v) => String(v.venueId) === venueFilter);
      const lanes = visibleVenues.map((venue) => ({
        venue,
        matches: filteredScheduled
          .filter((sm) => extractDateKey(sm.startTime) === dateKey && sm.venueId === venue.venueId)
          .sort(
            (a, b) =>
              (parseLocalDateTimeMs(a.startTime) ?? 0) - (parseLocalDateTimeMs(b.startTime) ?? 0),
          ),
      }));
      return { dateKey, lanes };
    });
  }, [availableDates, dateFilter, venueFilter, venues, filteredScheduled]);

  // Live preview of conflicts inside the assignment edit modal
  const draftPreviewMatch: ScheduledMatch | null = useMemo(() => {
    if (!editingDraft) return null;
    const startMs = parseLocalDateTimeMs(`${editingDraft.startTimeInput}:00`);
    if (startMs === null) return null;
    const venue = venues.find((v) => v.venueId === editingDraft.venueId);
    const endMs = startMs + Math.max(5, editingDraft.durationMinutes) * 60_000;
    return {
      matchId: editingDraft.matchId,
      roundId: editingDraft.roundId,
      venueId: editingDraft.venueId,
      venueName: venue?.name ?? `Venue #${editingDraft.venueId}`,
      startTime: formatLocalDateTimeIso(startMs),
      endTime: formatLocalDateTimeIso(endMs),
      durationMinutes: Math.max(5, editingDraft.durationMinutes),
      participant1Id: editingDraft.participant1Id,
      participant2Id: editingDraft.participant2Id,
      status: editingDraft.status,
    };
  }, [editingDraft, venues]);

  const draftConflicts = useMemo(() => {
    if (!draftPreviewMatch) return [];
    const others = scheduleResult.scheduledMatches.filter(
      (sm) => sm.matchId !== draftPreviewMatch.matchId,
    );
    return detectScheduleConflicts([...others, draftPreviewMatch], venues, rules).conflictMessages;
  }, [draftPreviewMatch, scheduleResult.scheduledMatches, venues, rules]);

  const openEditModal = (sm: ScheduledMatch) => {
    setEditingDraft({
      matchId: sm.matchId,
      roundId: sm.roundId,
      participant1Id: sm.participant1Id,
      participant2Id: sm.participant2Id,
      status: sm.status,
      venueId: sm.venueId,
      startTimeInput: toLocalInput(sm.startTime),
      durationMinutes: sm.durationMinutes,
    });
  };

  const openAssignModal = (um: UnscheduledMatchInfo) => {
    if (venues.length === 0) return;
    const defaultStart =
      rules.tournamentStart && toLocalInput(rules.tournamentStart)
        ? toLocalInput(rules.tournamentStart)
        : toLocalInput(formatLocalDateTimeIso(Date.now()));
    setEditingDraft({
      matchId: um.matchId,
      roundId: um.roundId,
      participant1Id: um.participant1Id,
      participant2Id: um.participant2Id,
      status: 'SCHEDULED',
      venueId: venues[0].venueId,
      startTimeInput: defaultStart,
      durationMinutes: rules.matchDurationMinutes,
    });
  };

  return (
    <div className="space-y-6">
      {/* Conflicts Banner */}
      {scheduleResult.conflicts.length > 0 ? (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-rose-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Scheduling Conflicts &amp; Constraint Warnings ({scheduleResult.conflicts.length})</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-rose-200/90">
            {scheduleResult.conflicts.map((c, idx) => (
              <li key={`${idx}-${c}`}>{c}</li>
            ))}
          </ul>
        </div>
      ) : (
        scheduleResult.scheduledMatches.length > 0 && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-950/20 px-4 py-3 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Zero venue overlaps, maintenance clashes, or participant rest violations detected.
            </span>
          </div>
        )
      )}

      {/* Venue Utilization */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-white">Venue Utilization</h3>
            <p className="text-xs text-slate-400">
              Percentage of daily venue capacity booked across scheduled calendar days.
            </p>
          </div>
          {scheduleResult.startTime && scheduleResult.endTime && (
            <div className="rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-1.5 font-mono text-[11px] text-slate-300">
              Span: {scheduleResult.startTime.replace('T', ' ').slice(0, 16)} →{' '}
              {scheduleResult.endTime.replace('T', ' ').slice(0, 16)} ({scheduleResult.totalDurationMinutes}m)
            </div>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((v) => {
            const pct = scheduleResult.venueUtilization[String(v.venueId)] ?? 0;
            const count = scheduleResult.scheduledMatches.filter((m) => m.venueId === v.venueId).length;
            return (
              <div key={v.venueId} className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-white">{v.name}</span>
                  <span className="font-mono text-[#00D4FF]">{pct.toFixed(1)}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#00D4FF] to-[#2563EB]"
                    style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                  <span>Court #{v.courtNumber}</span>
                  <span className="tabular-nums">{count} match(es) booked</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters + Scheduled Timeline / Table */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-4">
        <div className="flex flex-col justify-between gap-3 border-b border-[#1E293B] pb-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Scheduled Matches ({filteredScheduled.length}/{scheduleResult.scheduledMatches.length})
            </h3>
            <p className="text-xs text-slate-400">
              Filter by calendar day or venue, edit time/court assignments, or unassign matches.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter schedule by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D4FF] focus:outline-none"
            >
              <option value="ALL">All Dates ({availableDates.length})</option>
              {availableDates.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter schedule by venue"
              value={venueFilter}
              onChange={(e) => setVenueFilter(e.target.value)}
              className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D4FF] focus:outline-none"
            >
              <option value="ALL">All Venues ({venues.length})</option>
              {venues.map((v) => (
                <option key={v.venueId} value={String(v.venueId)}>
                  {v.name} (Court #{v.courtNumber})
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-lg border border-[#1E293B] bg-[#080D18] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('timeline')}
                aria-label="Timeline grid view"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                  viewMode === 'timeline' ? 'bg-[#00D4FF] text-slate-950 font-semibold' : 'text-slate-400'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Grid</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs ${
                  viewMode === 'table' ? 'bg-[#00D4FF] text-slate-950 font-semibold' : 'text-slate-400'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {filteredScheduled.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#1E293B] p-8 text-center text-xs text-slate-400">
            No scheduled matches match the current filters.
          </div>
        ) : viewMode === 'timeline' ? (
          <div className="space-y-5">
            {groupedByDateAndVenue.map(({ dateKey, lanes }) => (
              <div key={dateKey} className="space-y-3 rounded-xl border border-[#1E293B] bg-[#080D18]/80 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#00D4FF]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span className="font-mono">{dateKey}</span>
                </div>

                <div className="space-y-3">
                  {lanes.map(({ venue, matches }) => (
                    <div
                      key={venue.venueId}
                      className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3"
                    >
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-1.5 font-medium text-white">
                          <MapPin className="h-3.5 w-3.5 text-[#00D4FF]" />
                          <span>{venue.name}</span>
                          <span className="text-slate-400">(Court #{venue.courtNumber})</span>
                        </div>
                        <span className="font-mono text-[11px] text-slate-400">
                          {matches.length} slot(s)
                        </span>
                      </div>

                      {matches.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#1E293B] px-3 py-2 text-[11px] text-slate-500">
                          No matches assigned on this date.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                          {matches.map((sm) => {
                            const hasConflict = conflictReport.conflictingMatchIds.has(sm.matchId);
                            const label = matchLabelMap.get(sm.matchId) ?? `Round #${sm.roundId}`;
                            return (
                              <div
                                key={sm.matchId}
                                className={`rounded-xl border p-3 text-xs transition ${
                                  hasConflict
                                    ? 'border-rose-500/60 bg-rose-950/20'
                                    : 'border-[#1E293B] bg-[#080D18] hover:border-[#00D4FF]/40'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-1.5">
                                      <span className="font-mono text-[11px] font-semibold text-[#00D4FF]">
                                        Match #{sm.matchId}
                                      </span>
                                      <span className="text-[10px] text-slate-400">• {label}</span>
                                    </div>
                                    <div className="mt-1 font-medium text-white">
                                      {getParticipantName(sm.participant1Id)} vs{' '}
                                      {getParticipantName(sm.participant2Id)}
                                    </div>
                                  </div>
                                  <span
                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                                      sm.status === 'COMPLETED'
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : hasConflict
                                          ? 'bg-rose-500/20 text-rose-300'
                                          : 'bg-[#00D4FF]/15 text-[#00D4FF]'
                                    }`}
                                  >
                                    {hasConflict ? 'CONFLICT' : sm.status}
                                  </span>
                                </div>

                                <div className="mt-2.5 flex items-center justify-between border-t border-[#1E293B] pt-2">
                                  <div className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300">
                                    <Clock className="h-3 w-3 text-[#00D4FF]" />
                                    <span>
                                      {formatClock(sm.startTime)}–{formatClock(sm.endTime)} ({sm.durationMinutes}m)
                                    </span>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(sm)}
                                      aria-label={`Edit assignment for Match #${sm.matchId}`}
                                      className="rounded border border-[#1E293B] p-1 text-slate-300 hover:border-[#00D4FF]/50 hover:text-white"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onRemoveAssignment(sm.matchId)}
                                      aria-label={`Remove assignment for Match #${sm.matchId}`}
                                      className="rounded border border-rose-500/30 p-1 text-rose-300 hover:bg-rose-500/15"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1E293B] text-[11px] uppercase text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Match</th>
                  <th className="py-2 pr-3">Participants</th>
                  <th className="py-2 pr-3">Venue</th>
                  <th className="py-2 pr-3">Date &amp; Time</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E293B]">
                {filteredScheduled.map((sm) => {
                  const hasConflict = conflictReport.conflictingMatchIds.has(sm.matchId);
                  return (
                    <tr key={sm.matchId} className={hasConflict ? 'bg-rose-950/15' : ''}>
                      <td className="py-2.5 pr-3 font-mono text-[#00D4FF]">
                        #{sm.matchId}
                        <div className="text-[10px] font-sans text-slate-400">
                          {matchLabelMap.get(sm.matchId) ?? `Round #${sm.roundId}`}
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-white">
                        {getParticipantName(sm.participant1Id)} vs {getParticipantName(sm.participant2Id)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{sm.venueName}</td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300">
                        {extractDateKey(sm.startTime)} {formatClock(sm.startTime)}–{formatClock(sm.endTime)}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px]">
                        {hasConflict ? (
                          <span className="text-rose-300">CONFLICT</span>
                        ) : (
                          <span className="text-emerald-300">{sm.status}</span>
                        )}
                      </td>
                      <td className="py-2.5 text-right space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(sm)}
                          className="rounded border border-[#1E293B] px-2 py-1 text-[11px] text-slate-300 hover:border-[#00D4FF]/50 hover:text-white"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveAssignment(sm.matchId)}
                          className="rounded border border-rose-500/30 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15"
                        >
                          Unassign
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Unscheduled & Deferred Matches */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <h3 className="text-sm font-semibold text-white">
            Unscheduled Matches ({scheduleResult.unscheduledMatches.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Matches awaiting feeder results, missing participants, manually unassigned, or blocked by time/window constraints.
          </p>
          {scheduleResult.unscheduledMatches.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#1E293B] p-4 text-center text-xs text-slate-500">
              No unscheduled matches.
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {scheduleResult.unscheduledMatches.map((um) => {
                const knownParticipants = um.participant1Id !== -1 && um.participant2Id !== -1;
                return (
                  <div
                    key={um.matchId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] p-3 text-xs"
                  >
                    <div>
                      <div className="font-mono text-[11px] text-amber-300">
                        Match #{um.matchId} • {matchLabelMap.get(um.matchId) ?? `Round #${um.roundId}`}
                      </div>
                      <div className="mt-0.5 text-slate-200">
                        {getParticipantName(um.participant1Id)} vs {getParticipantName(um.participant2Id)}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">Reason: {um.reason}</div>
                    </div>
                    {knownParticipants && venues.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openAssignModal(um)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2.5 py-1.5 text-[11px] font-medium text-[#00D4FF] hover:bg-[#00D4FF]/20"
                      >
                        <PlusCircle className="h-3 w-3" />
                        <span>Assign Slot</span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <h3 className="text-sm font-semibold text-white">
            Deferred Matches ({scheduleResult.deferredMatches.length})
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Conditional matches (such as Double Elimination Reset Final) deferred until required conditions occur.
          </p>
          {scheduleResult.deferredMatches.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-[#1E293B] p-4 text-center text-xs text-slate-500">
              No deferred matches.
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {scheduleResult.deferredMatches.map((dm) => (
                <div
                  key={dm.matchId}
                  className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-amber-300">
                      Match #{dm.matchId} • {dm.bracketType}
                    </span>
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                      DEFERRED
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] font-mono text-slate-400">
                    Reason: {dm.reason}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Edit / Assign Slot Modal */}
      {editingDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit schedule slot for Match #${editingDraft.matchId}`}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-sm font-bold text-white">
                  Assign / Edit Schedule Slot — Match #{editingDraft.matchId}
                </h4>
                <p className="text-xs text-slate-400">
                  {getParticipantName(editingDraft.participant1Id)} vs{' '}
                  {getParticipantName(editingDraft.participant2Id)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="text-xs text-slate-400 hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-xs sm:col-span-2">
                <span className="text-slate-400">Venue / Court</span>
                <select
                  value={editingDraft.venueId}
                  onChange={(e) =>
                    setEditingDraft((d) => (d ? { ...d, venueId: Number(e.target.value) } : null))
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                >
                  {venues.map((v) => (
                    <option key={v.venueId} value={v.venueId}>
                      {v.name} (Court #{v.courtNumber})
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Start Date &amp; Time</span>
                <input
                  type="datetime-local"
                  value={editingDraft.startTimeInput}
                  onChange={(e) =>
                    setEditingDraft((d) => (d ? { ...d, startTimeInput: e.target.value } : null))
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Duration (minutes)</span>
                <input
                  type="number"
                  min={5}
                  value={editingDraft.durationMinutes}
                  onChange={(e) =>
                    setEditingDraft((d) =>
                      d ? { ...d, durationMinutes: Number(e.target.value) || 5 } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </label>
            </div>

            {draftConflicts.length > 0 && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
                <div className="font-semibold text-rose-300">
                  Detected Conflicts ({draftConflicts.length})
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[11px]">
                  {draftConflicts.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingDraft(null)}
                className="rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!draftPreviewMatch}
                onClick={() => {
                  if (draftPreviewMatch) {
                    onUpdateAssignment(draftPreviewMatch);
                    setEditingDraft(null);
                  }
                }}
                className="rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110 disabled:opacity-50"
              >
                Save Assignment
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
