import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GitFork,
  Layers,
  ShieldAlert,
  Trophy,
  Users,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import {
  EngineOriginBadge,
  FormatBadge,
  TournamentStatusBadge,
} from '../components/common/StatusBadge';
import { useTournaments } from '../state/TournamentContext';
import {
  FORMAT_CAPABILITIES,
  SEEDING_CAPABILITIES,
  SPORT_CAPABILITIES,
} from '../types/capabilities';
import type { TournamentFormat, TournamentStatus } from '../types/enums';
import type { Tournament } from '../types/tournament';

function countTournamentMatches(t: Tournament): { total: number; completed: number } {
  const roundMatches = t.rounds.flatMap((r) => r.matches);
  const groupMatches = t.groups.flatMap((g) => g.rounds.flatMap((r) => r.matches));
  const all = [...roundMatches, ...groupMatches];
  return {
    total: all.length,
    completed: all.filter((m) => m.status === 'COMPLETED').length,
  };
}

export function DashboardPage() {
  const {
    tournaments,
    selectedTournament,
    setSelectedTournamentId,
    adapterMode,
    bridgeHealth,
    loading,
    scheduleWorkspaces,
  } = useTournaments();

  const location = useLocation();
  const createdBannerName = (location.state as { createdTournamentName?: string } | null)?.createdTournamentName;
  const [dismissedBanner, setDismissedBanner] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'ALL' | TournamentStatus>('ALL');
  const [formatFilter, setFormatFilter] = useState<'ALL' | TournamentFormat>('ALL');

  const filteredTournaments = useMemo(() => {
    return tournaments.filter((t) => {
      const statusMatch = statusFilter === 'ALL' || t.status === statusFilter;
      const formatMatch = formatFilter === 'ALL' || t.rules.format === formatFilter;
      return statusMatch && formatMatch;
    });
  }, [tournaments, statusFilter, formatFilter]);

  const metrics = useMemo(() => {
    const ongoingCount = tournaments.filter((t) => t.status === 'ONGOING').length;
    const totalParticipants = tournaments.reduce((acc, t) => acc + t.participants.length, 0);
    const matchCounts = tournaments.reduce(
      (acc, t) => {
        const c = countTournamentMatches(t);
        return { total: acc.total + c.total, completed: acc.completed + c.completed };
      },
      { total: 0, completed: 0 },
    );
    return {
      totalTournaments: tournaments.length,
      ongoingCount,
      totalParticipants,
      totalMatches: matchCounts.total,
      completedMatches: matchCounts.completed,
    };
  }, [tournaments]);

  const activeCapability = selectedTournament
    ? FORMAT_CAPABILITIES.find((c) => c.format === selectedTournament.rules.format)
    : undefined;

  return (
    <div className="space-y-6">
      {createdBannerName && !dismissedBanner && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>
              Created tournament <strong className="text-white">{createdBannerName}</strong> in Mock Preview mode and added it to your active directory.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedBanner(true)}
            className="rounded border border-emerald-500/30 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Hero Header */}
      <section className="relative overflow-hidden rounded-2xl border border-[#1E293B] bg-gradient-to-br from-[#0D1628] via-[#0B1220] to-[#080D18] p-6">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-[#00D4FF]/10 blur-3xl" />
        <div className="relative flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-0.5 text-[11px] font-mono text-[#00D4FF]">
              <span>PHASE 1–9 ACTIVE</span>
              <span>•</span>
              <span>
                {adapterMode === 'mock-preview'
                  ? 'PREVIEW ADAPTER'
                  : bridgeHealth?.status === 'ok'
                    ? 'LIVE ENGINE BRIDGE CONNECTED'
                    : 'HTTP BRIDGE'}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
              Tournament Operations Command Center
            </h2>
            <p className="max-w-2xl text-sm text-slate-300">
              Unified frontend workspace aligned with both{' '}
              <code className="font-mono text-xs text-[#00D4FF]">main</code> (C++ Single Elimination &amp; Round
              Robin) and{' '}
              <code className="font-mono text-xs text-[#00D4FF]">phase-8-group-stage-knockout</code> (Group+Knockout,
              Double Elimination, Swiss, 7 Sports &amp; Scheduler).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/tournaments/new"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_24px_rgba(0,212,255,0.25)] transition hover:brightness-110"
            >
              <span>Create Tournament</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/formats"
              className="inline-flex items-center gap-2 rounded-xl border border-[#1E293B] bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-white"
            >
              <Layers className="h-4 w-4 text-[#00D4FF]" />
              <span>Explore Formats</span>
            </Link>
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Tournaments Loaded</span>
            <Trophy className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-white">{metrics.totalTournaments}</span>
            <span className="text-xs text-emerald-400">{metrics.ongoingCount} ongoing</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">
            {adapterMode === 'mock-preview' ? 'Sample dataset in preview state' : 'Fetched via FastAPI bridge'}
          </p>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Registered Entrants</span>
            <Users className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-white">{metrics.totalParticipants}</span>
            <span className="text-xs text-slate-400">players &amp; teams</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Supports PLAYER &amp; TEAM schemas</p>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Fixture Progress</span>
            <GitFork className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-white">
              {metrics.completedMatches}/{metrics.totalMatches}
            </span>
            <span className="text-xs text-slate-400">completed</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">Across knockout rounds &amp; groups</p>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Backend Engine Scope</span>
            <Activity className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="tabular-nums text-2xl font-bold text-white">7</span>
            <span className="text-xs text-slate-400">sports •</span>
            <span className="tabular-nums text-2xl font-bold text-[#00D4FF]">5</span>
            <span className="text-xs text-slate-400">formats</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">C++ Native + Python CLI verified</p>
        </div>
      </section>

      {/* Main Grid: Directory + Active Spotlight */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Tournament Directory */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 xl:col-span-2">
          <div className="flex flex-col justify-between gap-3 border-b border-[#1E293B] pb-4 sm:flex-row sm:items-center">
            <div>
              <h3 className="text-sm font-semibold text-white">Tournament Directory</h3>
              <p className="text-xs text-slate-400">
                Select a tournament to inspect its configuration and engine routing.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <select
                aria-label="Filter by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TournamentStatus)}
                className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D4FF] focus:outline-none"
              >
                <option value="ALL">All Statuses</option>
                <option value="DRAFT">Draft</option>
                <option value="REGISTRATION_OPEN">Registration Open</option>
                <option value="REGISTRATION_CLOSED">Registration Closed</option>
                <option value="ONGOING">Ongoing</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>

              <select
                aria-label="Filter by format"
                value={formatFilter}
                onChange={(e) => setFormatFilter(e.target.value as 'ALL' | TournamentFormat)}
                className="rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs text-slate-200 focus:border-[#00D4FF] focus:outline-none"
              >
                <option value="ALL">All Formats</option>
                <option value="SINGLE_ELIMINATION">Single Elimination</option>
                <option value="ROUND_ROBIN">Round Robin</option>
                <option value="GROUP_KNOCKOUT">Group + Knockout</option>
                <option value="DOUBLE_ELIMINATION">Double Elimination</option>
                <option value="SWISS">Swiss</option>
              </select>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {loading ? (
              <div className="rounded-xl border border-dashed border-[#1E293B] p-8 text-center text-xs text-slate-400">
                Loading tournaments...
              </div>
            ) : filteredTournaments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#1E293B] p-8 text-center text-xs text-slate-400">
                {adapterMode === 'fastapi-bridge'
                  ? 'No tournaments returned from FastAPI bridge. Switch to Preview mode to inspect sample layouts.'
                  : 'No tournaments match the selected filters.'}
              </div>
            ) : (
              filteredTournaments.map((t) => {
                const isSelected = selectedTournament?.tournamentId === t.tournamentId;
                const counts = countTournamentMatches(t);
                const cap = FORMAT_CAPABILITIES.find((c) => c.format === t.rules.format);
                const schedCount = scheduleWorkspaces[t.tournamentId]?.scheduleResult?.scheduledMatches.length ?? 0;
                return (
                  <button
                    key={t.tournamentId}
                    type="button"
                    onClick={() => setSelectedTournamentId(t.tournamentId)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-[#00D4FF]/60 bg-[#0F1B33] shadow-[0_0_24px_rgba(0,212,255,0.08)]'
                        : 'border-[#1E293B] bg-[#080D18]/80 hover:border-slate-700 hover:bg-[#0B1324]'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[#00D4FF]">#{t.tournamentId}</span>
                          <span className="text-sm font-semibold text-white">{t.name}</span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span>{t.sport}</span>
                          <span>•</span>
                          <span>{t.category}</span>
                          <span>•</span>
                          <span className="tabular-nums">{t.participants.length} entrants</span>
                          {t.groups.length > 0 && (
                            <>
                              <span>•</span>
                              <span className="tabular-nums">{t.groups.length} groups</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <TournamentStatusBadge status={t.status} />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E293B]/80 pt-2.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <FormatBadge format={t.rules.format} />
                        {cap && <EngineOriginBadge origin={cap.authoritativeEngine} />}
                      </div>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400">
                        Matches: {counts.completed}/{counts.total}
                        {schedCount > 0 ? ` • Scheduled: ${schedCount}` : ''}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Active Tournament Spotlight */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <h3 className="text-sm font-semibold text-white">Active Tournament Spotlight</h3>
          <p className="text-xs text-slate-400">Rules &amp; quick navigation for the selected event.</p>

          {selectedTournament ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-[#00D4FF]">
                      ID #{selectedTournament.tournamentId}
                    </div>
                    <div className="mt-0.5 text-base font-bold text-white">
                      {selectedTournament.name}
                    </div>
                    <div className="text-xs text-slate-400">
                      {selectedTournament.sport} — {selectedTournament.category}
                    </div>
                  </div>
                  <TournamentStatusBadge status={selectedTournament.status} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2.5 border-t border-[#1E293B] pt-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Format</dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {selectedTournament.rules.format}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Tie-Break</dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {selectedTournament.rules.tieBreakMethod}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Seeding</dt>
                    <dd className="mt-0.5 font-medium text-slate-200">
                      {selectedTournament.rules.seedingMethod}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Match Duration</dt>
                    <dd className="mt-0.5 tabular-nums font-medium text-slate-200">
                      {selectedTournament.rules.matchDurationMinutes}m (rest {selectedTournament.rules.restMinutes}m)
                    </dd>
                  </div>
                  {typeof selectedTournament.rules.customRules?.startDate === 'string' && (
                    <div className="col-span-2">
                      <dt className="text-slate-500">Target Date</dt>
                      <dd className="mt-0.5 font-mono text-slate-200">
                        {selectedTournament.rules.customRules.startDate}
                      </dd>
                    </div>
                  )}
                  {typeof selectedTournament.rules.customRules?.description === 'string' && (
                    <div className="col-span-2">
                      <dt className="text-slate-500">Description</dt>
                      <dd className="mt-0.5 text-slate-300">
                        {selectedTournament.rules.customRules.description}
                      </dd>
                    </div>
                  )}
                </dl>
              </div>

              {activeCapability && activeCapability.caveats.length > 0 && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-3.5 text-xs text-amber-200/90">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>Engine Routing Note</span>
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed">
                    {activeCapability.caveats.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Quick Navigation
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <Link
                    to="/participants"
                    className="rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-white"
                  >
                    Participants ({selectedTournament.participants.length})
                  </Link>
                  <Link
                    to="/brackets"
                    className="rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-white"
                  >
                    Brackets ({selectedTournament.rounds.length}R)
                  </Link>
                  <Link
                    to="/groups"
                    className="rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-white"
                  >
                    Groups ({selectedTournament.groups.length})
                  </Link>
                  <Link
                    to="/schedule"
                    className="rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-white"
                  >
                    Schedule ({scheduleWorkspaces[selectedTournament.tournamentId]?.scheduleResult?.scheduledMatches.length ?? 0} slotted)
                  </Link>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-[#1E293B] p-6 text-center text-xs text-slate-400">
              No active tournament selected.
            </div>
          )}
        </div>
      </section>

      {/* Backend Capability Audit */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Format Support Across Branches */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <div>
              <h3 className="text-sm font-semibold text-white">Format Support Matrix</h3>
              <p className="text-xs text-slate-400">
                Verified across <code className="font-mono">main</code> and{' '}
                <code className="font-mono">phase-8-group-stage-knockout</code>.
              </p>
            </div>
          </div>
          <div className="mt-3 divide-y divide-[#1E293B]">
            {FORMAT_CAPABILITIES.map((fmt) => (
              <div key={fmt.format} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <div className="font-medium text-slate-100">{fmt.label}</div>
                  <div className="text-[11px] text-slate-400">
                    main: <span className="font-mono text-slate-300">{fmt.mainBranchSupport}</span> • phase-8:{' '}
                    <span className="font-mono text-emerald-300">{fmt.phase8Support}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <EngineOriginBadge origin={fmt.authoritativeEngine} />
                  {fmt.pythonCliSupported ? (
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                      CLI OK
                    </span>
                  ) : (
                    <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                      C++ Only
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sports & Seeding Gaps */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
            <h3 className="text-sm font-semibold text-white">Supported Sports (Python Registry &amp; C++)</h3>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {SPORT_CAPABILITIES.map((sport) => (
                <div
                  key={sport.sportName}
                  className="flex items-center justify-between rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs"
                >
                  <div>
                    <div className="font-medium text-slate-100">{sport.sportName}</div>
                    <div className="text-[10px] text-slate-400">
                      {sport.defaultMatchDurationMinutes}m • {sport.allowsDrawsByNature ? 'Draws OK' : 'No Draws'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {sport.cppNativeSupport && (
                      <span className="rounded bg-indigo-500/15 px-1.5 py-0.5 text-[10px] font-mono text-indigo-300">
                        C++
                      </span>
                    )}
                    {sport.pythonEngineSupport && (
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-mono text-[#00D4FF]">
                        Py
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              <h3 className="text-sm font-semibold text-white">Known Backend Limitations</h3>
            </div>
            <ul className="mt-2.5 space-y-2 text-xs text-slate-300">
              {SEEDING_CAPABILITIES.filter((s) => !s.backendImplemented).map((s) => (
                <li key={s.method} className="flex items-start gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-400" />
                  <span>
                    <code className="font-mono text-amber-300">SeedingMethod.{s.method}</code>: {s.note}
                  </span>
                </li>
              ))}
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span>
                  <code className="font-mono text-slate-200">Team.rankingValue</code> returns{' '}
                  <code className="font-mono">0</code> in both C++ &amp; Python; team ranking requires explicit
                  assignment or future backend update.
                </span>
              </li>
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
