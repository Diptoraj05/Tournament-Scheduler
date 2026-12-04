import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CheckCircle2,
  Clock,
  GitFork,
  ListOrdered,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { MatchCard } from '../components/brackets/MatchCard';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { useTournaments } from '../state/TournamentContext';
import type { Participant } from '../types/tournament';
import { isGroupStageComplete } from '../utils/fixturePreview';

export function GroupsPage() {
  const { selectedTournament, adapterMode, generateTournamentFixtures } = useTournaments();
  const [selectedGroupId, setSelectedGroupId] = useState<number | 'ALL'>('ALL');
  const [generating, setGenerating] = useState(false);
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
        <ListOrdered className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Select or create a <code className="font-mono">GROUP_KNOCKOUT</code> tournament to manage groups.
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

  const isGroupFormat = selectedTournament.rules.format === 'GROUP_KNOCKOUT';
  const groups = selectedTournament.groups;
  const qualifiersPerGroup = selectedTournament.rules.qualifiersPerGroup;
  const groupStageDone = isGroupStageComplete(selectedTournament);
  const totalGroupMatches = groups.reduce(
    (sum, g) => sum + g.rounds.reduce((rSum, r) => rSum + r.matches.length, 0),
    0,
  );
  const completedGroupMatches = groups.reduce(
    (sum, g) =>
      sum +
      g.rounds.reduce(
        (rSum, r) => rSum + r.matches.filter((m) => m.status === 'COMPLETED').length,
        0,
      ),
    0,
  );

  const handleGenerateGroups = async () => {
    setError(null);
    setGenerating(true);
    const res = await generateTournamentFixtures(selectedTournament);
    setGenerating(false);
    if (!res.success) {
      setError(res.error);
    }
  };

  if (!isGroupFormat) {
    return (
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-8">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-bold text-white">{selectedTournament.name}</h2>
          <FormatBadge format={selectedTournament.rules.format} />
        </div>
        <p className="mt-2 max-w-xl text-xs leading-relaxed text-slate-300">
          Group Management applies only to <code className="font-mono text-[#00D4FF]">GROUP_KNOCKOUT</code>{' '}
          tournaments. The active tournament uses{' '}
          <code className="font-mono">{selectedTournament.rules.format}</code>.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to="/brackets"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>Open Fixtures &amp; Brackets</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-200"
          >
            <span>Switch Tournament on Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const visibleGroups =
    selectedGroupId === 'ALL' ? groups : groups.filter((g) => g.groupId === selectedGroupId);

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
          <p className="mt-1 text-xs text-slate-400">
            Snake-seeded Round Robin groups ({selectedTournament.rules.numberOfGroups} configured) advancing top{' '}
            <strong className="text-[#00D4FF]">{qualifiersPerGroup}</strong> per group to Knockout Stage.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/brackets"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/20"
          >
            <GitFork className="h-3.5 w-3.5" />
            <span>Fixtures &amp; Brackets</span>
          </Link>
          <button
            type="button"
            disabled={generating || selectedTournament.participants.length < 2}
            onClick={() => void handleGenerateGroups()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {generating
                ? 'Generating...'
                : adapterMode === 'mock-preview'
                  ? groups.length > 0
                    ? 'Regenerate Group Preview'
                    : 'Generate Group Preview (Mock)'
                  : 'Generate Groups via Backend'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Groups Active</div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-white">
            {groups.length}{' '}
            <span className="text-xs font-normal text-slate-400">
              / {selectedTournament.rules.numberOfGroups} configured
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Qualifiers Per Group</div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-[#00D4FF]">
            {qualifiersPerGroup}
            <span className="ml-2 text-xs font-normal text-slate-400">
              ({groups.length * qualifiersPerGroup} total KO seeds)
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Group Match Progress</div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-white">
            {completedGroupMatches}/{totalGroupMatches}
          </div>
          <div className="mt-1 inline-flex items-center gap-1 text-[11px]">
            {groupStageDone ? (
              <span className="inline-flex items-center gap-1 text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" /> Group Stage Complete
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-300">
                <Clock className="h-3.5 w-3.5" /> In Progress
              </span>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Knockout Progression</div>
          <div className="mt-1 text-sm font-bold text-white">
            {selectedTournament.rounds.length > 0
              ? `Knockout Generated (${selectedTournament.rounds.length}R)`
              : groupStageDone
                ? 'Ready for Cross-Seeding'
                : 'Locked Until Group Completion'}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Tie-break: <code className="font-mono">{selectedTournament.rules.tieBreakMethod}</code>
          </div>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-slate-500" />
          <h3 className="mt-3 text-sm font-semibold text-white">Groups Not Generated Yet</h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-slate-400">
            Generate snake-seeded groups to distribute {selectedTournament.participants.length} participant(s) across{' '}
            {selectedTournament.rules.numberOfGroups} group(s) with Round Robin fixtures.
          </p>
          <button
            type="button"
            disabled={generating || selectedTournament.participants.length < 2}
            onClick={() => void handleGenerateGroups()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {adapterMode === 'mock-preview' ? 'Generate Group Preview (Mock)' : 'Generate Groups via Backend'}
            </span>
          </button>
        </div>
      ) : (
        <>
          {/* Group Filter Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedGroupId('ALL')}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  selectedGroupId === 'ALL'
                    ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-[#1E293B] bg-[#0D1424] text-slate-300 hover:text-white'
                }`}
              >
                All Groups ({groups.length})
              </button>
              {groups.map((g) => (
                <button
                  key={g.groupId}
                  type="button"
                  onClick={() => setSelectedGroupId(g.groupId)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    selectedGroupId === g.groupId
                      ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                      : 'border-[#1E293B] bg-[#0D1424] text-slate-300 hover:text-white'
                  }`}
                >
                  {g.groupName}
                </button>
              ))}
            </div>

            <Link
              to="/brackets"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#00D4FF] hover:underline"
            >
              <span>View Stage 2 Knockout Bracket</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Group Cards */}
          <div className="space-y-6">
            {visibleGroups.map((group) => {
              const gTotal = group.rounds.reduce((acc, r) => acc + r.matches.length, 0);
              const gDone = group.rounds.reduce(
                (acc, r) => acc + r.matches.filter((m) => m.status === 'COMPLETED').length,
                0,
              );

              return (
                <section
                  key={group.groupId}
                  className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
                    <div>
                      <h3 className="text-base font-bold text-white">{group.groupName}</h3>
                      <p className="text-xs text-slate-400">
                        {group.participants.length} entrants • Top {qualifiersPerGroup} qualify
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-slate-300">
                      Matches: {gDone}/{gTotal} completed
                    </span>
                  </div>

                  {/* Participants & Standings Split */}
                  <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
                    {/* Roster */}
                    <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
                      <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Snake-Seeded Entrants ({group.participants.length})
                      </h4>
                      <ul className="mt-3 space-y-1.5 text-xs">
                        {group.participants.map((p) => (
                          <li
                            key={p.id}
                            className="flex items-center justify-between rounded-lg border border-[#1E293B]/70 bg-[#0D1424] px-2.5 py-1.5"
                          >
                            <span className="font-medium text-white">{p.name}</span>
                            <span className="font-mono text-[11px] text-[#00D4FF]">#{p.id}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Group Standings */}
                    <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4 xl:col-span-2">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Group Standings
                        </h4>
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                          <Award className="h-3.5 w-3.5" />
                          <span>Top {qualifiersPerGroup} Qualify</span>
                        </span>
                      </div>

                      {group.standings.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-400">Standings not initialized yet.</p>
                      ) : (
                        <div className="mt-3 overflow-x-auto">
                          <table className="w-full text-left text-xs">
                            <thead>
                              <tr className="border-b border-[#1E293B] text-[10px] uppercase tracking-wider text-slate-400">
                                <th className="py-2 pr-3">Pos</th>
                                <th className="py-2 pr-3">Entrant</th>
                                <th className="py-2 pr-3 text-right">P</th>
                                <th className="py-2 pr-3 text-right">W</th>
                                <th className="py-2 pr-3 text-right">D</th>
                                <th className="py-2 pr-3 text-right">L</th>
                                <th className="py-2 pr-3 text-right">GD</th>
                                <th className="py-2 pr-3 text-right">PD</th>
                                <th className="py-2 text-right">Pts</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#1E293B]/70">
                              {group.standings.map((s, idx) => {
                                const qualifies = idx < qualifiersPerGroup;
                                const pInfo = participantMap.get(s.participantId);
                                return (
                                  <tr
                                    key={s.participantId}
                                    className={qualifies ? 'bg-emerald-950/15' : ''}
                                  >
                                    <td className="py-2 pr-3 font-mono tabular-nums">
                                      <span
                                        className={`inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold ${
                                          qualifies
                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {idx + 1}
                                      </span>
                                    </td>
                                    <td className="py-2 pr-3">
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-white">
                                          {pInfo ? pInfo.name : `Participant #${s.participantId}`}
                                        </span>
                                        {qualifies && (
                                          <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300">
                                            QUALIFIER
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-slate-300">
                                      {s.matchesPlayed}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-emerald-300">
                                      {s.wins}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-slate-300">
                                      {s.draws}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-rose-300">
                                      {s.losses}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-slate-300">
                                      {s.gameDifference}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-slate-300">
                                      {s.pointDifference}
                                    </td>
                                    <td className="py-2 text-right font-mono font-bold tabular-nums text-[#00D4FF]">
                                      {s.points}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Group Fixtures */}
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      {group.groupName} Fixtures
                    </h4>
                    <div className="mt-3 space-y-3">
                      {group.rounds.map((r) => (
                        <div key={r.roundId} className="space-y-2">
                          <div className="font-mono text-[11px] font-semibold text-slate-300">
                            {r.roundName}
                          </div>
                          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                            {r.matches.map((m) => (
                              <MatchCard
                                key={m.matchId}
                                match={m}
                                participantMap={participantMap}
                                showDependencies={false}
                              />
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
