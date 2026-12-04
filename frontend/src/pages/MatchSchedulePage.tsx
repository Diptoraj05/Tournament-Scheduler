import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Code2,
  Layers,
  MapPin,
  Play,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { ScheduleTimelineView } from '../components/schedule/ScheduleTimelineView';
import { VenueManagerPanel } from '../components/schedule/VenueManagerPanel';
import { useTournaments } from '../state/TournamentContext';
import type { SchedulingStrategy } from '../types/enums';
import type { ScheduledMatch, SchedulingRules, Venue } from '../types/scheduling';
import {
  collectTournamentMatches,
  createDefaultSchedulingRules,
  formatTimeInput,
  normalizeTimeString,
  recalculateScheduleResultMetrics,
  removeScheduledMatchAssignment,
  updateScheduledMatchAssignment,
  validateSchedulingRules,
} from '../utils/schedulingPreview';

type ScheduleTab = 'timeline' | 'venues' | 'rules';

function toDatetimeLocalValue(iso: string | null): string {
  if (!iso) return '';
  const m = /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2})/.exec(iso);
  return m ? m[1].replace(' ', 'T') : '';
}

function fromDatetimeLocalValue(val: string): string | null {
  if (!val.trim()) return null;
  return val.length === 16 ? `${val}:00` : val;
}

const STRATEGY_OPTIONS: Array<{
  value: SchedulingStrategy;
  label: string;
  description: string;
}> = [
  {
    value: 'PARALLEL',
    label: 'PARALLEL',
    description: 'Evaluates all venues and assigns each match to the earliest-free balanced venue.',
  },
  {
    value: 'EARLIEST_AVAILABLE',
    label: 'EARLIEST_AVAILABLE',
    description: 'Tries every venue and selects the earliest global start slot respecting rest.',
  },
  {
    value: 'SEQUENTIAL',
    label: 'SEQUENTIAL',
    description: 'Schedules matches sequentially on the primary venue (Venue #1) with changeover gaps.',
  },
];

export function MatchSchedulePage() {
  const {
    adapterMode,
    selectedTournament,
    getTournamentScheduleWorkspace,
    saveTournamentScheduleWorkspace,
    runTournamentSchedule,
  } = useTournaments();

  const [activeTab, setActiveTab] = useState<ScheduleTab>('timeline');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [running, setRunning] = useState(false);
  const [showJsonInspector, setShowJsonInspector] = useState(false);

  const workspace = useMemo(
    () => (selectedTournament ? getTournamentScheduleWorkspace(selectedTournament) : null),
    [selectedTournament, getTournamentScheduleWorkspace],
  );

  const [rulesDraft, setRulesDraft] = useState<SchedulingRules | null>(
    workspace ? workspace.rules : null,
  );

  useEffect(() => {
    if (workspace) {
      setRulesDraft(structuredClone(workspace.rules));
    } else {
      setRulesDraft(null);
    }
    setFeedback(null);
  }, [selectedTournament?.tournamentId, workspace?.lastUpdatedAt]);

  const allMatches = useMemo(
    () => (selectedTournament ? collectTournamentMatches(selectedTournament) : []),
    [selectedTournament],
  );

  const matchLabelMap = useMemo(() => {
    const map = new Map<number, string>();
    for (const item of allMatches) {
      map.set(
        item.match.matchId,
        item.groupName ? `${item.groupName} • ${item.roundName}` : item.roundName,
      );
    }
    return map;
  }, [allMatches]);

  const rulesValidation = useMemo(
    () => (rulesDraft ? validateSchedulingRules(rulesDraft) : { valid: true, errors: [] }),
    [rulesDraft],
  );

  if (!selectedTournament || !workspace || !rulesDraft) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-8 text-center">
        <h2 className="text-base font-semibold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Select or create a tournament first to configure venues, scheduling rules, and match timelines.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
        >
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const handleVenuesChange = (nextVenues: Venue[]) => {
    const nextRules: SchedulingRules = {
      ...rulesDraft,
      maxParallelMatches: Math.min(rulesDraft.maxParallelMatches, Math.max(1, nextVenues.length)),
    };
    setRulesDraft(nextRules);
    const updatedResult = workspace.scheduleResult
      ? recalculateScheduleResultMetrics(
          workspace.scheduleResult.scheduledMatches,
          workspace.scheduleResult.unscheduledMatches,
          workspace.scheduleResult.deferredMatches,
          nextVenues,
          nextRules,
        )
      : null;
    saveTournamentScheduleWorkspace(selectedTournament.tournamentId, {
      venues: nextVenues,
      rules: nextRules,
      scheduleResult: updatedResult,
      lastUpdatedAt: new Date().toISOString(),
    });
    setFeedback({
      type: 'success',
      text: `Updated venues (${nextVenues.length} configured) in ${
        adapterMode === 'mock-preview' ? 'Mock Preview' : 'session workspace'
      }.`,
    });
  };

  const handleSaveRules = () => {
    if (!rulesValidation.valid) {
      setFeedback({ type: 'error', text: rulesValidation.errors.join(' ') });
      return;
    }
    const updatedResult = workspace.scheduleResult
      ? recalculateScheduleResultMetrics(
          workspace.scheduleResult.scheduledMatches,
          workspace.scheduleResult.unscheduledMatches,
          workspace.scheduleResult.deferredMatches,
          workspace.venues,
          rulesDraft,
        )
      : null;
    saveTournamentScheduleWorkspace(selectedTournament.tournamentId, {
      venues: workspace.venues,
      rules: rulesDraft,
      scheduleResult: updatedResult,
      lastUpdatedAt: new Date().toISOString(),
    });
    setFeedback({
      type: 'success',
      text: 'Saved SchedulingRules configuration.',
    });
  };

  const handleResetRules = () => {
    const defaults = createDefaultSchedulingRules(selectedTournament, workspace.venues.length);
    setRulesDraft(defaults);
    saveTournamentScheduleWorkspace(selectedTournament.tournamentId, {
      venues: workspace.venues,
      rules: defaults,
      scheduleResult: workspace.scheduleResult,
      lastUpdatedAt: new Date().toISOString(),
    });
    setFeedback({
      type: 'success',
      text: `Reset SchedulingRules to ${selectedTournament.sport} sport defaults.`,
    });
  };

  const handleGenerateSchedule = async () => {
    if (!rulesValidation.valid) {
      setFeedback({ type: 'error', text: rulesValidation.errors.join(' ') });
      setActiveTab('rules');
      return;
    }
    setRunning(true);
    setFeedback(null);
    const response = await runTournamentSchedule(selectedTournament, workspace.venues, rulesDraft);
    setRunning(false);

    if (!response.success) {
      setFeedback({ type: 'error', text: response.error });
      return;
    }

    const res = response.data.scheduleResult;
    setActiveTab('timeline');
    setFeedback({
      type: res.conflicts.length > 0 ? 'error' : 'success',
      text: `Generated ${adapterMode === 'mock-preview' ? 'Mock Preview' : 'Engine'} schedule: ${res.scheduledMatches.length} scheduled, ${res.unscheduledMatches.length} unscheduled, ${res.deferredMatches.length} deferred, ${res.conflicts.length} conflict(s).`,
    });
  };

  const handleUpdateAssignment = (updatedMatch: ScheduledMatch) => {
    if (!workspace.scheduleResult) return;
    const nextResult = updateScheduledMatchAssignment(
      workspace.scheduleResult,
      updatedMatch,
      workspace.venues,
      workspace.rules,
    );
    saveTournamentScheduleWorkspace(selectedTournament.tournamentId, {
      venues: workspace.venues,
      rules: workspace.rules,
      scheduleResult: nextResult,
      lastUpdatedAt: new Date().toISOString(),
    });
    setFeedback({
      type: nextResult.conflicts.length > 0 ? 'error' : 'success',
      text:
        nextResult.conflicts.length > 0
          ? `Updated Match #${updatedMatch.matchId} assignment with ${nextResult.conflicts.length} conflict(s).`
          : `Updated schedule assignment for Match #${updatedMatch.matchId}.`,
    });
  };

  const handleRemoveAssignment = (matchId: number) => {
    if (!workspace.scheduleResult) return;
    const nextResult = removeScheduledMatchAssignment(
      workspace.scheduleResult,
      matchId,
      workspace.venues,
      workspace.rules,
    );
    saveTournamentScheduleWorkspace(selectedTournament.tournamentId, {
      venues: workspace.venues,
      rules: workspace.rules,
      scheduleResult: nextResult,
      lastUpdatedAt: new Date().toISOString(),
    });
    setFeedback({
      type: 'success',
      text: `Unassigned Match #${matchId} and moved it to Unscheduled Matches.`,
    });
  };

  const sched = workspace.scheduleResult;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1628] via-[#0B1220] to-[#080D18] p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-2.5 py-0.5 font-mono text-[11px] text-[#00D4FF]">
                {adapterMode === 'mock-preview'
                  ? 'MOCK PREVIEW SCHEDULER'
                  : 'FASTAPI BRIDGE -> python_engine.cli schedule'}
              </span>
              <FormatBadge format={selectedTournament.rules.format} />
              <TournamentStatusBadge status={selectedTournament.status} />
            </div>
            <h2 className="text-lg font-bold text-white sm:text-xl">
              Match Schedule &amp; Venue Management — {selectedTournament.name}
            </h2>
            <p className="max-w-3xl text-xs text-slate-300">
              {adapterMode === 'mock-preview'
                ? 'Running client-side preview simulation aligned with Venue, SchedulingRules, TimeSlot, ScheduledMatch, and ScheduleResult contracts. Does not execute live python_engine CLI unless FastAPI bridge is active.'
                : 'Executing live scheduling requests against the configured HTTP bridge endpoint (/api/engine/schedule).'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={handleGenerateSchedule}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_24px_rgba(0,212,255,0.25)] transition hover:brightness-110 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>{running ? 'Scheduling...' : 'Generate Schedule'}</span>
            </button>
          </div>
        </div>
      </section>

      {feedback && (
        <div
          className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs ${
            feedback.type === 'error'
              ? 'border-rose-500/40 bg-rose-950/25 text-rose-200'
              : 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3.5">
          <div className="text-[11px] text-slate-400">Fixture Pool</div>
          <div className="mt-1 tabular-nums text-xl font-bold text-white">{allMatches.length}</div>
          <div className="text-[10px] text-slate-500">Total tournament matches</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3.5">
          <div className="text-[11px] text-slate-400">Scheduled</div>
          <div className="mt-1 tabular-nums text-xl font-bold text-[#00D4FF]">
            {sched ? sched.scheduledMatches.length : 0}
          </div>
          <div className="text-[10px] text-slate-500">Assigned to time slots</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3.5">
          <div className="text-[11px] text-slate-400">Unscheduled</div>
          <div className="mt-1 tabular-nums text-xl font-bold text-amber-300">
            {sched ? sched.unscheduledMatches.length : allMatches.filter((m) => !m.match.isBye).length}
          </div>
          <div className="text-[10px] text-slate-500">Pending slots / feeders</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3.5">
          <div className="text-[11px] text-slate-400">Deferred</div>
          <div className="mt-1 tabular-nums text-xl font-bold text-slate-200">
            {sched ? sched.deferredMatches.length : 0}
          </div>
          <div className="text-[10px] text-slate-500">Conditional / Reset Final</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-3.5">
          <div className="text-[11px] text-slate-400">Conflicts / Venues</div>
          <div
            className={`mt-1 tabular-nums text-xl font-bold ${
              sched && sched.conflicts.length > 0 ? 'text-rose-400' : 'text-emerald-400'
            }`}
          >
            {sched ? sched.conflicts.length : 0} / {workspace.venues.length}
          </div>
          <div className="text-[10px] text-slate-500">Active conflicts / courts</div>
        </div>
      </section>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#1E293B] pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('timeline')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
            activeTab === 'timeline'
              ? 'bg-[#00D4FF]/15 text-[#00D4FF] border border-[#00D4FF]/40'
              : 'border border-[#1E293B] bg-[#0D1424] text-slate-300 hover:text-white'
          }`}
        >
          <CalendarClock className="h-3.5 w-3.5" />
          <span>Schedule &amp; Timeline</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('venues')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
            activeTab === 'venues'
              ? 'bg-[#00D4FF]/15 text-[#00D4FF] border border-[#00D4FF]/40'
              : 'border border-[#1E293B] bg-[#0D1424] text-slate-300 hover:text-white'
          }`}
        >
          <MapPin className="h-3.5 w-3.5" />
          <span>Venues &amp; Courts ({workspace.venues.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rules')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium transition ${
            activeTab === 'rules'
              ? 'bg-[#00D4FF]/15 text-[#00D4FF] border border-[#00D4FF]/40'
              : 'border border-[#1E293B] bg-[#0D1424] text-slate-300 hover:text-white'
          }`}
        >
          <Sliders className="h-3.5 w-3.5" />
          <span>Scheduling Rules</span>
        </button>
      </div>

      {/* Tab Content */}
      {activeTab === 'timeline' && (
        <>
          {allMatches.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-8 text-center">
              <Layers className="mx-auto h-8 w-8 text-slate-500" />
              <h3 className="mt-3 text-sm font-semibold text-white">No Fixtures Generated Yet</h3>
              <p className="mt-1 text-xs text-slate-400">
                Generate tournament fixtures first on the Fixtures &amp; Brackets page before running the scheduler.
              </p>
              <Link
                to="/brackets"
                className="mt-4 inline-flex items-center rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
              >
                Go to Fixtures &amp; Brackets
              </Link>
            </div>
          ) : !sched ? (
            <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-8 text-center">
              <CalendarClock className="mx-auto h-8 w-8 text-[#00D4FF]" />
              <h3 className="mt-3 text-sm font-semibold text-white">
                Ready to Schedule {allMatches.length} Match(es)
              </h3>
              <p className="mx-auto mt-1 max-w-lg text-xs text-slate-400">
                {workspace.venues.length} venue(s) and {rulesDraft.schedulingStrategy} strategy are ready. Click{' '}
                <strong className="text-white">Generate Schedule</strong> to assign time slots, inspect venue utilization, and audit conflicts.
              </p>
              <button
                type="button"
                onClick={handleGenerateSchedule}
                className="mt-4 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950"
              >
                <Play className="h-3.5 w-3.5" />
                <span>Generate Schedule</span>
              </button>
            </div>
          ) : (
            <ScheduleTimelineView
              scheduleResult={sched}
              venues={workspace.venues}
              rules={workspace.rules}
              participants={selectedTournament.participants}
              matchLabelMap={matchLabelMap}
              onUpdateAssignment={handleUpdateAssignment}
              onRemoveAssignment={handleRemoveAssignment}
            />
          )}
        </>
      )}

      {activeTab === 'venues' && (
        <VenueManagerPanel venues={workspace.venues} onChangeVenues={handleVenuesChange} />
      )}

      {activeTab === 'rules' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-4">
              <div>
                <h3 className="text-sm font-semibold text-white">SchedulingRules Configuration</h3>
                <p className="text-xs text-slate-400">
                  Mirrors{' '}
                  <code className="font-mono text-[#00D4FF]">python_engine.scheduling.SchedulingRules</code>
                  . Engine defaults seeded from {selectedTournament.sport}.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetRules}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-slate-300 hover:border-slate-600 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Sport Defaults</span>
                </button>
                <button
                  type="button"
                  onClick={handleSaveRules}
                  className="rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950 hover:brightness-110"
                >
                  Save Rules
                </button>
              </div>
            </div>

            {!rulesValidation.valid && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/25 p-3 text-xs text-rose-200">
                <ul className="list-disc space-y-1 pl-4">
                  {rulesValidation.errors.map((err) => (
                    <li key={err}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Strategy Cards */}
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-300">Scheduling Strategy</div>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                {STRATEGY_OPTIONS.map((opt) => {
                  const selected = rulesDraft.schedulingStrategy === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setRulesDraft((prev) =>
                          prev ? { ...prev, schedulingStrategy: opt.value } : null,
                        )
                      }
                      className={`rounded-xl border p-3.5 text-left transition ${
                        selected
                          ? 'border-[#00D4FF]/60 bg-[#0F1B33]'
                          : 'border-[#1E293B] bg-[#080D18] hover:border-slate-700'
                      }`}
                    >
                      <div className="font-mono text-xs font-semibold text-[#00D4FF]">
                        {opt.label}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                        {opt.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Numeric & Time Inputs */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs">
                <span className="text-slate-400">Match Duration (minutes)</span>
                <input
                  type="number"
                  min={1}
                  value={rulesDraft.matchDurationMinutes}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, matchDurationMinutes: Number(e.target.value) } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Changeover Buffer (minutes)</span>
                <input
                  type="number"
                  min={0}
                  value={rulesDraft.changeoverMinutes}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, changeoverMinutes: Number(e.target.value) } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Min Participant Rest (minutes)</span>
                <input
                  type="number"
                  min={0}
                  value={rulesDraft.minRestMinutes}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, minRestMinutes: Number(e.target.value) } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Max Parallel Matches</span>
                <input
                  type="number"
                  min={1}
                  value={rulesDraft.maxParallelMatches}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, maxParallelMatches: Number(e.target.value) || 1 } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs lg:col-span-2">
                <span className="text-slate-400">Tournament Start Date &amp; Time</span>
                <input
                  type="datetime-local"
                  value={toDatetimeLocalValue(rulesDraft.tournamentStart)}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, tournamentStart: fromDatetimeLocalValue(e.target.value) } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs lg:col-span-2">
                <span className="text-slate-400">Tournament Deadline (optional)</span>
                <input
                  type="datetime-local"
                  value={toDatetimeLocalValue(rulesDraft.tournamentEnd)}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, tournamentEnd: fromDatetimeLocalValue(e.target.value) } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Daily Start Window</span>
                <input
                  type="time"
                  value={formatTimeInput(rulesDraft.dailyStartTime)}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p
                        ? { ...p, dailyStartTime: normalizeTimeString(e.target.value, '09:00:00') }
                        : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Daily End Window</span>
                <input
                  type="time"
                  value={formatTimeInput(rulesDraft.dailyEndTime)}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p
                        ? { ...p, dailyEndTime: normalizeTimeString(e.target.value, '18:00:00') }
                        : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white"
                />
              </label>

              <label className="block text-xs">
                <span className="text-slate-400">Max Multi-Day Horizon (days)</span>
                <input
                  type="number"
                  min={1}
                  disabled={!rulesDraft.allowMultiDay}
                  value={rulesDraft.maxDays}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, maxDays: Number(e.target.value) || 1 } : null,
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white disabled:opacity-50"
                />
              </label>
            </div>

            {/* Toggles */}
            <div className="flex flex-wrap gap-6 border-t border-[#1E293B] pt-4 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.allowMultiDay}
                  onChange={(e) =>
                    setRulesDraft((p) => (p ? { ...p, allowMultiDay: e.target.checked } : null))
                  }
                  className="h-4 w-4 rounded border-[#1E293B] bg-[#080D18] accent-[#00D4FF]"
                />
                <span>Allow Multi-Day Scheduling</span>
              </label>

              <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={rulesDraft.allowUnresolvedScheduling}
                  onChange={(e) =>
                    setRulesDraft((p) =>
                      p ? { ...p, allowUnresolvedScheduling: e.target.checked } : null,
                    )
                  }
                  className="h-4 w-4 rounded border-[#1E293B] bg-[#080D18] accent-[#00D4FF]"
                />
                <span>Defer Unresolved Feeder Matches Without Conflict</span>
              </label>
            </div>
          </div>

          {/* JSON Contract Inspector */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-4">
            <button
              type="button"
              onClick={() => setShowJsonInspector((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-medium text-slate-300 hover:text-white"
            >
              <span className="inline-flex items-center gap-2">
                <Code2 className="h-4 w-4 text-[#00D4FF]" />
                <span>Scheduling JSON Contract Payload (ScheduleRequest / ScheduleResult)</span>
              </span>
              <span className="font-mono text-[11px] text-[#00D4FF]">
                {showJsonInspector ? 'Hide' : 'Inspect'}
              </span>
            </button>
            {showJsonInspector && (
              <pre className="mt-3 max-h-80 overflow-auto rounded-xl border border-[#1E293B] bg-[#080D18] p-3 font-mono text-[11px] text-slate-300">
                {JSON.stringify(
                  {
                    venues: workspace.venues,
                    rules: rulesDraft,
                    scheduleResult: workspace.scheduleResult,
                  },
                  null,
                  2,
                )}
              </pre>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
