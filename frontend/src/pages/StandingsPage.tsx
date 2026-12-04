import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardEdit,
  GitFork,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { StandingsTable } from '../components/standings/StandingsTable';
import { useTournaments } from '../state/TournamentContext';
import { TIE_BREAK_LABELS } from '../types/capabilities';
import type { TieBreakMethod } from '../types/enums';
import type { Participant } from '../types/tournament';
import { isGroupStageComplete } from '../utils/fixturePreview';

export function StandingsPage() {
  const {
    selectedTournament,
    adapterMode,
    refreshTournamentStandings,
    updateTournament,
  } = useTournaments();

  const [previewTieBreak, setPreviewTieBreak] = useState<TieBreakMethod | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const participantMap = useMemo(() => {
    const map = new Map<number, Participant>();
    for (const p of selectedTournament?.participants ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [selectedTournament]);

  if (!selectedTournament) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
        <Award className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Select or create a tournament to view standings and rankings.
        </p>
        <Link
          to="/tournaments/new"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950"
        >
          <Plus className="h-4 w-4" />
          <span>Create Tournament</span>
        </Link>
      </div>
    );
  }

  const format = selectedTournament.rules.format;
  const activeTieBreak = previewTieBreak ?? selectedTournament.rules.tieBreakMethod;
  const isSwiss = format === 'SWISS';
  const isGroupKnockout = format === 'GROUP_KNOCKOUT';
  const isSingleElim = format === 'SINGLE_ELIMINATION';
  const groupStageDone = isGroupStageComplete(selectedTournament);

  const handleRecalculate = async () => {
    setError(null);
    setBusy(true);
    const res = await refreshTournamentStandings(selectedTournament);
    setBusy(false);
    if (!res.success) {
      setError(res.error);
    }
  };

  const handleApplyTieBreakRule = async (method: TieBreakMethod) => {
    setPreviewTieBreak(null);
    setError(null);
    const res = await updateTournament({
      ...selectedTournament,
      rules: {
        ...selectedTournament.rules,
        tieBreakMethod: method,
      },
    });
    if (!res.success) {
      setError(res.error);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#00D4FF]">#{selectedTournament.tournamentId}</span>
            <h2 className="text-lg font-bold text-white sm:text-xl">{selectedTournament.name}</h2>
            <TournamentStatusBadge status={selectedTournament.status} />
            <FormatBadge format={format} />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Official Tie-Break:{' '}
            <code className="font-mono text-[#00D4FF]">
              {selectedTournament.rules.tieBreakMethod}
            </code>{' '}
            • Win/Draw/Loss pts:{' '}
            <span className="font-mono tabular-nums text-slate-200">
              {selectedTournament.rules.pointsForWin} / {selectedTournament.rules.pointsForDraw} /{' '}
              {selectedTournament.rules.pointsForLoss}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs">
            <span className="text-slate-400">Tie-Break:</span>
            <select
              aria-label="Select tie-break method"
              value={activeTieBreak}
              onChange={(e) => setPreviewTieBreak(e.target.value as TieBreakMethod)}
              className="bg-transparent font-mono text-xs text-white focus:outline-none"
            >
              {(Object.keys(TIE_BREAK_LABELS) as TieBreakMethod[]).map((method) => (
                <option key={method} value={method} className="bg-[#080D18]">
                  {TIE_BREAK_LABELS[method].label}
                </option>
              ))}
            </select>
            {previewTieBreak && previewTieBreak !== selectedTournament.rules.tieBreakMethod && (
              <button
                type="button"
                onClick={() => void handleApplyTieBreakRule(previewTieBreak)}
                className="ml-1 rounded bg-[#00D4FF] px-2 py-0.5 text-[10px] font-semibold text-slate-950"
              >
                Save Rule
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={busy || isSingleElim}
            onClick={() => void handleRecalculate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF] disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
            <span>
              {adapterMode === 'mock-preview' ? 'Recalculate (Mock)' : 'Sync via Backend'}
            </span>
          </button>

          <Link
            to="/results"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <ClipboardEdit className="h-3.5 w-3.5" />
            <span>Enter Results</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* Format-aware content */}
      {isSingleElim ? (
        <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-8 text-center">
          <GitFork className="mx-auto h-9 w-9 text-[#00D4FF]" />
          <h3 className="mt-3 text-base font-bold text-white">
            Single Elimination Uses Bracket Progression
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-slate-300">
            Consistent with C++ <code className="font-mono">TournamentEngine</code> and Python{' '}
            <code className="font-mono">cli.py</code> (<code className="font-mono">UNSUPPORTED_FORMAT</code> for{' '}
            <code className="font-mono">standings</code>), Single Elimination tournaments do not maintain a points table.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Link
              to="/brackets"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <span>View Knockout Bracket</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : isGroupKnockout ? (
        selectedTournament.groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
            <Award className="mx-auto h-9 w-9 text-slate-500" />
            <h3 className="mt-3 text-sm font-semibold text-white">No Group Standings Yet</h3>
            <p className="mt-1 text-xs text-slate-400">
              Generate groups first on Group Management or Fixtures &amp; Brackets to initialize per-group standings.
            </p>
            <Link
              to="/groups"
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <span>Open Group Management</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#0B1220] px-4 py-3 text-xs">
              <div className="flex items-center gap-2">
                {groupStageDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Award className="h-4 w-4 text-[#00D4FF]" />
                )}
                <span className="text-slate-200">
                  {groupStageDone
                    ? 'Group Stage Complete — Top qualifiers highlighted below have advanced.'
                    : `Top ${selectedTournament.rules.qualifiersPerGroup} participant(s) per group qualify for Knockout Stage.`}
                </span>
              </div>
              <Link to="/groups" className="font-medium text-[#00D4FF] hover:underline">
                Manage Groups →
              </Link>
            </div>

            {selectedTournament.groups.map((group) => (
              <section
                key={group.groupId}
                className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5"
              >
                <StandingsTable
                  standings={group.standings}
                  participantMap={participantMap}
                  tieBreakMethod={activeTieBreak}
                  qualifiersHighlightCount={selectedTournament.rules.qualifiersPerGroup}
                  title={`${group.groupName} Standings`}
                />
              </section>
            ))}
          </div>
        )
      ) : selectedTournament.standings.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
          <Award className="mx-auto h-9 w-9 text-slate-500" />
          <h3 className="mt-3 text-sm font-semibold text-white">No Standings Recorded Yet</h3>
          <p className="mt-1 text-xs text-slate-400">
            Generate fixtures and record match results to populate the standings table.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link
              to="/brackets"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-200"
            >
              <span>Fixtures &amp; Brackets</span>
            </Link>
            <Link
              to="/results"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
            >
              <span>Enter Match Results</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <StandingsTable
            standings={selectedTournament.standings}
            participantMap={participantMap}
            tieBreakMethod={activeTieBreak}
            showSwissMetrics={isSwiss}
            title={isSwiss ? 'Swiss System Standings (Buchholz & Sonneborn-Berger)' : 'Tournament Standings'}
          />
        </section>
      )}
    </div>
  );
}
