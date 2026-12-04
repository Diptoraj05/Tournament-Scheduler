import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Ban,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Cpu,
  GitFork,
  Plus,
  Search,
  Trophy,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { SportScoreForm } from '../components/results/SportScoreForm';
import { useTournaments } from '../state/TournamentContext';
import type { SportScoreData } from '../types/sports';
import type { Match, Participant } from '../types/tournament';
import { formatScoreSummary, isMatchBye } from '../utils/fixturePreview';
import { computeAllowDrawsForMatch } from '../utils/sportScoring';

interface IndexedMatch {
  match: Match;
  roundName: string;
  roundNumber: number;
  groupName?: string;
  stageLabel: string;
  isBye: boolean;
  isReadyToScore: boolean;
}

export function MatchResultEntryPage() {
  const {
    selectedTournament,
    adapterMode,
    validateMatchScore,
    recordMatchResult,
  } = useTournaments();

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'COMPLETED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const participantMap = useMemo(() => {
    const map = new Map<number, Participant>();
    for (const p of selectedTournament?.participants ?? []) {
      map.set(p.id, p);
    }
    return map;
  }, [selectedTournament]);

  const allMatches: IndexedMatch[] = useMemo(() => {
    if (!selectedTournament) return [];
    const items: IndexedMatch[] = [];

    for (const g of selectedTournament.groups) {
      for (const r of g.rounds) {
        for (const m of r.matches) {
          const bye = isMatchBye(m);
          const ready =
            !bye &&
            m.status !== 'COMPLETED' &&
            m.status !== 'CANCELLED' &&
            m.participant1Id !== -1 &&
            m.participant2Id !== -1;
          items.push({
            match: m,
            roundName: r.roundName,
            roundNumber: r.roundNumber,
            groupName: g.groupName,
            stageLabel: `${g.groupName} • ${r.roundName}`,
            isBye: bye,
            isReadyToScore: ready,
          });
        }
      }
    }

    for (const r of selectedTournament.rounds) {
      for (const m of r.matches) {
        const bye = isMatchBye(m);
        const ready =
          !bye &&
          m.status !== 'COMPLETED' &&
          m.status !== 'CANCELLED' &&
          m.participant1Id !== -1 &&
          m.participant2Id !== -1;
        items.push({
          match: m,
          roundName: r.roundName,
          roundNumber: r.roundNumber,
          stageLabel:
            selectedTournament.rules.format === 'GROUP_KNOCKOUT'
              ? `Knockout • ${r.roundName}`
              : r.roundName,
          isBye: bye,
          isReadyToScore: ready,
        });
      }
    }

    return items;
  }, [selectedTournament]);

  const filteredMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMatches.filter((item) => {
      if (statusFilter === 'PENDING') {
        if (item.match.status === 'COMPLETED' || item.match.status === 'CANCELLED') return false;
      } else if (statusFilter === 'COMPLETED') {
        if (item.match.status !== 'COMPLETED') return false;
      }

      if (!q) return true;
      const p1Name =
        item.match.participant1Id !== -1
          ? participantMap.get(item.match.participant1Id)?.name ?? ''
          : '';
      const p2Name =
        item.match.participant2Id !== -1
          ? participantMap.get(item.match.participant2Id)?.name ?? ''
          : '';
      return (
        String(item.match.matchId).includes(q) ||
        item.stageLabel.toLowerCase().includes(q) ||
        p1Name.toLowerCase().includes(q) ||
        p2Name.toLowerCase().includes(q)
      );
    });
  }, [allMatches, statusFilter, searchQuery, participantMap]);

  if (!selectedTournament) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
        <ClipboardEdit className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Select or create a tournament first to enter match results.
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

  const activeSelection =
    allMatches.find((item) => item.match.matchId === selectedMatchId) ??
    filteredMatches.find((item) => item.isReadyToScore) ??
    filteredMatches[0] ??
    null;

  const pendingCount = allMatches.filter(
    (m) => m.match.status !== 'COMPLETED' && m.match.status !== 'CANCELLED',
  ).length;
  const completedCount = allMatches.filter((m) => m.match.status === 'COMPLETED').length;

  const getParticipantLabel = (id: number, bye: boolean): string => {
    if (id !== -1) {
      return participantMap.get(id)?.name ?? `Participant #${id}`;
    }
    return bye ? 'BYE' : 'TBD';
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
            <FormatBadge format={selectedTournament.rules.format} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>
              Sport: <strong className="text-[#00D4FF]">{selectedTournament.sport}</strong>
            </span>
            <span>•</span>
            <span>{selectedTournament.category}</span>
            <span>•</span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-300">
              <Cpu className="h-3 w-3 text-[#00D4FF]" />
              {adapterMode === 'mock-preview'
                ? 'Mock Preview Validator'
                : selectedTournament.rules.format === 'SINGLE_ELIMINATION' ||
                    selectedTournament.rules.format === 'ROUND_ROBIN'
                  ? 'Live Engine (C++ + Python Sport Validator)'
                  : 'Live Engine (Python CLI)'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/brackets"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>View Brackets</span>
          </Link>
          {selectedTournament.rules.format === 'GROUP_KNOCKOUT' && (
            <Link
              to="/groups"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/20"
            >
              <span>Group Standings</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {successNotice && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{successNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="text-[11px] text-emerald-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {allMatches.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
          <GitFork className="mx-auto h-9 w-9 text-slate-500" />
          <h3 className="mt-3 text-sm font-semibold text-white">No Fixtures Available to Score</h3>
          <p className="mt-1 text-xs text-slate-400">
            Generate fixtures on the Fixtures &amp; Brackets page first before recording match results.
          </p>
          <Link
            to="/brackets"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <span>Go to Fixtures &amp; Brackets</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Left: Match Directory */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 xl:col-span-5 space-y-4">
            <div className="space-y-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  aria-label="Search matches"
                  placeholder="Search by match #, round, group, or participant..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-[#1E293B] bg-[#080D18] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'ALL' as const, label: `All (${allMatches.length})` },
                  { key: 'PENDING' as const, label: `Pending (${pendingCount})` },
                  { key: 'COMPLETED' as const, label: `Completed (${completedCount})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setStatusFilter(tab.key)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      statusFilter === tab.key
                        ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                        : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {filteredMatches.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#1E293B] p-6 text-center text-xs text-slate-400">
                  No matches match the current filter.
                </div>
              ) : (
                filteredMatches.map((item) => {
                  const isSelected = activeSelection?.match.matchId === item.match.matchId;
                  const p1Label = getParticipantLabel(item.match.participant1Id, item.isBye);
                  const p2Label = getParticipantLabel(item.match.participant2Id, item.isBye);
                  const summary = formatScoreSummary(item.match.scoreData);

                  return (
                    <button
                      key={item.match.matchId}
                      type="button"
                      onClick={() => {
                        setSelectedMatchId(item.match.matchId);
                        setSuccessNotice(null);
                      }}
                      className={`w-full rounded-xl border p-3 text-left text-xs transition ${
                        isSelected
                          ? 'border-[#00D4FF] bg-[#0F1E36] shadow-[0_0_20px_rgba(0,212,255,0.12)]'
                          : 'border-[#1E293B] bg-[#080D18] hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-[#00D4FF]">
                          M{item.match.matchId} • {item.stageLabel}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-mono ${
                            item.isBye
                              ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                              : item.match.status === 'COMPLETED'
                                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                                : item.isReadyToScore
                                  ? 'border-cyan-500/35 bg-cyan-500/10 text-[#00D4FF]'
                                  : 'border-slate-700 bg-slate-800 text-slate-400'
                          }`}
                        >
                          {item.isBye
                            ? 'BYE'
                            : item.match.status === 'COMPLETED'
                              ? 'COMPLETED'
                              : item.isReadyToScore
                                ? 'READY'
                                : 'WAITING TBD'}
                        </span>
                      </div>

                      <div className="mt-1.5 font-medium text-white">
                        {p1Label} <span className="text-slate-500">vs</span> {p2Label}
                      </div>

                      {summary && (
                        <div className="mt-1 font-mono text-[11px] text-emerald-300">
                          Result: {summary}
                        </div>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Active Match Score Entry or Result Inspector */}
          <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 xl:col-span-7">
            {!activeSelection ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Select a match from the list to view details or enter scores.
              </div>
            ) : (
              <div className="space-y-5">
                <div className="border-b border-[#1E293B] pb-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-xs text-[#00D4FF]">
                      Match #{activeSelection.match.matchId} • {activeSelection.stageLabel}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400">
                      Status: {activeSelection.match.status}
                    </span>
                  </div>
                  <h3 className="mt-1 text-lg font-bold text-white">
                    {getParticipantLabel(activeSelection.match.participant1Id, activeSelection.isBye)}{' '}
                    <span className="text-sm font-normal text-slate-400">vs</span>{' '}
                    {getParticipantLabel(activeSelection.match.participant2Id, activeSelection.isBye)}
                  </h3>
                </div>

                {activeSelection.isBye ? (
                  <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-5 text-xs text-amber-200">
                    <div className="flex items-center gap-2 font-semibold text-amber-300">
                      <Ban className="h-4 w-4" />
                      <span>BYE Match — Score Entry Disabled</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed">
                      This match is an automatic BYE advancement for{' '}
                      <strong>
                        {getParticipantLabel(activeSelection.match.winnerId, false)}
                      </strong>
                      . BYE matches cannot be scored.
                    </p>
                  </div>
                ) : activeSelection.match.status === 'COMPLETED' ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-5 text-xs">
                      <div className="flex items-center gap-2 font-semibold text-emerald-300">
                        <Trophy className="h-4 w-4" />
                        <span>
                          Match Completed —{' '}
                          {activeSelection.match.winnerId === -1
                            ? 'Draw'
                            : `Winner: ${getParticipantLabel(activeSelection.match.winnerId, false)} (#${activeSelection.match.winnerId})`}
                        </span>
                      </div>
                      {formatScoreSummary(activeSelection.match.scoreData) && (
                        <div className="mt-2 font-mono text-sm text-[#00D4FF]">
                          Score: {formatScoreSummary(activeSelection.match.scoreData)}
                        </div>
                      )}
                      <p className="mt-2 text-[11px] text-slate-300">
                        Duplicate result submission is blocked for completed matches (matching C++{' '}
                        <code className="font-mono">recordResult</code> and Python{' '}
                        <code className="font-mono">record_result</code>).
                      </p>
                    </div>

                    {Object.keys(activeSelection.match.scoreData).length > 0 && (
                      <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
                        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Recorded ScoreData Payload
                        </div>
                        <pre className="mt-2 overflow-auto font-mono text-[11px] text-slate-300">
                          {JSON.stringify(activeSelection.match.scoreData, null, 2)}
                        </pre>
                      </div>
                    )}
                  </div>
                ) : activeSelection.match.status === 'CANCELLED' ? (
                  <div className="rounded-xl border border-slate-700 bg-slate-900/60 p-5 text-xs text-slate-300">
                    This match is <code className="font-mono">CANCELLED</code> (e.g. an unneeded Reset Final) and cannot be scored.
                  </div>
                ) : !activeSelection.isReadyToScore ? (
                  <div className="rounded-xl border border-slate-700 bg-[#080D18] p-5 text-xs text-slate-300">
                    <div className="flex items-center gap-2 font-semibold text-slate-200">
                      <Clock className="h-4 w-4 text-[#00D4FF]" />
                      <span>Waiting on Upstream Match Progression</span>
                    </div>
                    <p className="mt-1.5 text-slate-400">
                      Both participants must be assigned before scores can be entered. Complete feeder matches first.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {adapterMode === 'mock-preview' ? (
                      <div className="flex items-start gap-2 rounded-xl border border-[#00D4FF]/25 bg-[#0A1628] p-3 text-[11px] text-slate-300">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00D4FF]" />
                        <span>
                          Running via <strong>MockPreviewAdapter</strong>: score rules mirror{' '}
                          <code className="font-mono">python_engine/sports/</code> locally in your browser. Not sent to C++/Python yet.
                        </span>
                      </div>
                    ) : selectedTournament.rules.format === 'ROUND_ROBIN' &&
                      (selectedTournament.sport === 'Football' ||
                        selectedTournament.sport === 'Hockey') ? (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-500/35 bg-amber-950/20 p-3 text-[11px] text-amber-200">
                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>
                          Native C++ <code className="font-mono">TournamentEngine::recordRoundRobinResult</code> rejects
                          drawn matches even for {selectedTournament.sport}. Use overtime/penalties/shootout to decide a
                          winner in Live C++ Round Robin.
                        </span>
                      </div>
                    ) : null}

                    <SportScoreForm
                      matchId={activeSelection.match.matchId}
                      sportName={selectedTournament.sport}
                      p1Id={activeSelection.match.participant1Id}
                      p2Id={activeSelection.match.participant2Id}
                      p1Name={getParticipantLabel(activeSelection.match.participant1Id, false)}
                      p2Name={getParticipantLabel(activeSelection.match.participant2Id, false)}
                      allowDraws={computeAllowDrawsForMatch(
                        selectedTournament,
                        activeSelection.match.matchId,
                        { cppRoundRobinNoDraws: adapterMode === 'fastapi-bridge' },
                      )}
                      onValidate={async (scoreData: SportScoreData) => {
                        const res = await validateMatchScore({
                          sportName: selectedTournament.sport,
                          participant1Id: activeSelection.match.participant1Id,
                          participant2Id: activeSelection.match.participant2Id,
                          scoreData,
                          allowDraws: computeAllowDrawsForMatch(
                            selectedTournament,
                            activeSelection.match.matchId,
                            { cppRoundRobinNoDraws: adapterMode === 'fastapi-bridge' },
                          ),
                        });
                        if (res.success) {
                          return { ok: true, result: res.data };
                        }
                        return { ok: false, error: res.error };
                      }}
                      onSubmit={async (scoreData: SportScoreData) => {
                        const res = await recordMatchResult({
                          tournament: selectedTournament,
                          matchId: activeSelection.match.matchId,
                          scoreData,
                        });
                        if (res.success) {
                          setSuccessNotice(
                            `Match #${activeSelection.match.matchId} recorded (${res.data.isDraw ? 'Draw' : `Winner: ${getParticipantLabel(res.data.winnerId, false)}`}). Brackets, standings, and Dashboard updated.`,
                          );
                          return { ok: true };
                        }
                        return { ok: false, error: res.error };
                      }}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
