import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CheckCircle2,
  GripVertical,
  Info,
  Plus,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { useTournaments } from '../state/TournamentContext';
import {
  BYE_POLICY_CAPABILITIES,
  SEEDING_CAPABILITIES,
} from '../types/capabilities';
import type { ByePolicy, SeedingMethod } from '../types/enums';
import type { Participant } from '../types/tournament';
import {
  computeSingleEliminationByePreview,
  describeFormatByeBehavior,
} from '../utils/byePreview';
import {
  buildSeededPreview,
  getBackendRankingValue,
  shuffleParticipants,
} from '../utils/seeding';

function readNumberArray(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map((v) => Number(v)).filter((n) => Number.isInteger(n));
}

export function SeedingPage() {
  const { selectedTournament, updateTournament } = useTournaments();
  const [draggedId, setDraggedId] = useState<number | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const participants = selectedTournament?.participants ?? [];
  const customRules = selectedTournament?.rules.customRules ?? {};

  const manualOrderIds = useMemo(
    () => readNumberArray(customRules.manualSeedOrder),
    [customRules.manualSeedOrder],
  );
  const randomOrderIds = useMemo(
    () => readNumberArray(customRules.randomSeedOrder),
    [customRules.randomSeedOrder],
  );
  const hybridProtectedCount =
    typeof customRules.hybridProtectedCount === 'number'
      ? customRules.hybridProtectedCount
      : Math.min(2, participants.length);
  const hybridShuffledTailIds = useMemo(
    () => readNumberArray(customRules.hybridShuffledTailIds),
    [customRules.hybridShuffledTailIds],
  );

  const method: SeedingMethod = selectedTournament?.rules.seedingMethod ?? 'RANKING';
  const byePolicy: ByePolicy = selectedTournament?.rules.byePolicy ?? 'HIGHEST_SEEDS';

  const seededParticipants: Participant[] = useMemo(() => {
    return buildSeededPreview(participants, method, {
      manualOrderIds,
      randomOrderIds,
      hybridProtectedCount,
      hybridShuffledTailIds,
    });
  }, [
    participants,
    method,
    manualOrderIds,
    randomOrderIds,
    hybridProtectedCount,
    hybridShuffledTailIds,
  ]);

  const singleElimPreview = useMemo(
    () => computeSingleEliminationByePreview(seededParticipants),
    [seededParticipants],
  );

  if (!selectedTournament) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
        <Shuffle className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Select or create a tournament first to configure seeding and preview BYEs.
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

  const formatByeSummary = describeFormatByeBehavior(
    selectedTournament.rules.format,
    participants.length,
    selectedTournament.rules.numberOfGroups,
    selectedTournament.rules.qualifiersPerGroup,
  );

  const persistRulesUpdate = async (
    partialRules: Partial<typeof selectedTournament.rules>,
    extraCustomRules?: Record<string, unknown>,
    notice?: string,
  ) => {
    const res = await updateTournament({
      ...selectedTournament,
      rules: {
        ...selectedTournament.rules,
        ...partialRules,
        customRules: {
          ...(selectedTournament.rules.customRules ?? {}),
          ...(extraCustomRules ?? {}),
        },
      },
    });
    if (res.success && notice) {
      setSaveMessage(notice);
    }
  };

  const handleSelectMethod = (nextMethod: SeedingMethod) => {
    const extra: Record<string, unknown> = {};
    if (nextMethod === 'MANUAL' && manualOrderIds.length === 0) {
      extra.manualSeedOrder = seededParticipants.map((p) => p.id);
    }
    if (nextMethod === 'RANDOM' && randomOrderIds.length === 0) {
      extra.randomSeedOrder = shuffleParticipants(participants).map((p) => p.id);
    }
    void persistRulesUpdate(
      { seedingMethod: nextMethod },
      extra,
      `Seeding method updated to ${nextMethod}.`,
    );
  };

  const handleSelectByePolicy = (nextPolicy: ByePolicy) => {
    void persistRulesUpdate(
      { byePolicy: nextPolicy },
      undefined,
      `BYE policy updated to ${nextPolicy}.`,
    );
  };

  const commitManualOrder = (nextList: Participant[]) => {
    void persistRulesUpdate(
      { seedingMethod: 'MANUAL' },
      { manualSeedOrder: nextList.map((p) => p.id) },
      'Manual seed order saved.',
    );
  };

  const moveManualItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= seededParticipants.length) return;
    const copy = [...seededParticipants];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    commitManualOrder(copy);
  };

  const handleDropOnItem = (targetId: number) => {
    if (draggedId === null || draggedId === targetId) return;
    const fromIdx = seededParticipants.findIndex((p) => p.id === draggedId);
    const toIdx = seededParticipants.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...seededParticipants];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    setDraggedId(null);
    commitManualOrder(copy);
  };

  const handleGenerateRandomPreview = () => {
    const shuffled = shuffleParticipants(participants);
    void persistRulesUpdate(
      { seedingMethod: 'RANDOM' },
      { randomSeedOrder: shuffled.map((p) => p.id) },
      'Generated new randomized seeding preview.',
    );
  };

  const handleHybridChange = (protectedCount: number, reshuffleTail: boolean) => {
    const ranked = buildSeededPreview(participants, 'RANKING');
    const clamped = Math.max(0, Math.min(ranked.length, protectedCount));
    const tail = ranked.slice(clamped);
    const nextTailIds = reshuffleTail
      ? shuffleParticipants(tail).map((p) => p.id)
      : hybridShuffledTailIds.length > 0
        ? hybridShuffledTailIds
        : tail.map((p) => p.id);

    void persistRulesUpdate(
      { seedingMethod: 'HYBRID' },
      {
        hybridProtectedCount: clamped,
        hybridShuffledTailIds: nextTailIds,
      },
      'Updated Hybrid preview configuration.',
    );
  };

  const selectedMethodCap = SEEDING_CAPABILITIES.find((s) => s.method === method)!;
  const selectedByeCap = BYE_POLICY_CAPABILITIES.find((b) => b.policy === byePolicy)!;
  const hasTeams = participants.some((p) => p.type === 'TEAM');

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
            Configure seeding order and inspect BYE allocation previews for {participants.length} registered entrant(s).
          </p>
        </div>

        <Link
          to="/participants"
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Manage Participants ({participants.length})</span>
        </Link>
      </div>

      {saveMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/35 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{saveMessage}</span>
          </span>
          <button
            type="button"
            onClick={() => setSaveMessage(null)}
            className="text-[11px] text-emerald-300 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Seeding Method + BYE Policy Selector */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 xl:col-span-2">
          <h3 className="text-sm font-semibold text-white">Seeding Method</h3>
          <p className="text-xs text-slate-400">
            Only <code className="font-mono text-[#00D4FF]">RANKING</code> is executed by C++ / Python backend engines. Other modes provide UI previews only.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SEEDING_CAPABILITIES.map((cap) => {
              const active = method === cap.method;
              return (
                <button
                  key={cap.method}
                  type="button"
                  onClick={() => handleSelectMethod(cap.method)}
                  className={`rounded-xl border p-4 text-left transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#0F1E36] shadow-[0_0_20px_rgba(0,212,255,0.12)]'
                      : 'border-[#1E293B] bg-[#080D18] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{cap.method}</span>
                    {cap.backendImplemented ? (
                      <span className="rounded border border-emerald-500/40 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                        Engine Supported
                      </span>
                    ) : (
                      <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                        Preview Only
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs font-medium text-slate-200">{cap.label}</div>
                  <p className="mt-1 text-[11px] leading-relaxed text-slate-400">{cap.note}</p>
                </button>
              );
            })}
          </div>

          {/* Mode-specific controls */}
          {method === 'RANDOM' && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 text-xs">
              <div className="text-amber-200">
                <strong>Randomized Preview Only:</strong> Backend{' '}
                <code className="font-mono">seedParticipants()</code> ignores{' '}
                <code className="font-mono">RANDOM</code> and sorts by{' '}
                <code className="font-mono">rankingValue</code>.
              </div>
              <button
                type="button"
                disabled={participants.length < 2}
                onClick={handleGenerateRandomPreview}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#00D4FF] px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-50"
              >
                <Shuffle className="h-3.5 w-3.5" />
                <span>Reshuffle Preview</span>
              </button>
            </div>
          )}

          {method === 'HYBRID' && (
            <div className="mt-4 space-y-3 rounded-xl border border-amber-500/30 bg-amber-950/15 p-4 text-xs">
              <div className="flex items-start gap-2 text-amber-200">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <span>
                  <strong>Hybrid Preview-Only Configuration:</strong> Protects top N ranked seeds and randomizes the remaining entrants in the UI preview. Not implemented in C++ or Python engines.
                </span>
              </div>
              <div className="flex flex-wrap items-end gap-4">
                <div>
                  <label htmlFor="hybrid-top-count" className="block text-[11px] text-slate-300">
                    Protected Top Ranked Seeds
                  </label>
                  <input
                    id="hybrid-top-count"
                    type="number"
                    min={0}
                    max={participants.length}
                    value={hybridProtectedCount}
                    onChange={(e) => handleHybridChange(Number(e.target.value), false)}
                    className="mt-1 w-28 rounded-lg border border-[#1E293B] bg-[#080D18] px-2.5 py-1.5 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={participants.length - hybridProtectedCount < 2}
                  onClick={() => handleHybridChange(hybridProtectedCount, true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00D4FF] disabled:opacity-50"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Shuffle Unprotected Pool</span>
                </button>
              </div>
            </div>
          )}
        </section>

        {/* BYE Policy */}
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
          <h3 className="text-sm font-semibold text-white">BYE Allocation Policy</h3>
          <p className="text-xs text-slate-400">
            Stored in <code className="font-mono">TournamentRules.byePolicy</code>.
          </p>

          <div className="mt-4 space-y-2.5">
            {BYE_POLICY_CAPABILITIES.map((b) => {
              const active = byePolicy === b.policy;
              return (
                <button
                  key={b.policy}
                  type="button"
                  onClick={() => handleSelectByePolicy(b.policy)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#0F1E36]'
                      : 'border-[#1E293B] bg-[#080D18] hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-white">{b.label}</span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                        b.backendImplemented
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                      }`}
                    >
                      {b.backendImplemented ? 'Supported' : 'Enum Only'}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{b.note}</p>
                </button>
              );
            })}
          </div>

          {(!selectedMethodCap.backendImplemented || !selectedByeCap.backendImplemented) && (
            <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-500/25 bg-amber-950/15 p-3 text-[11px] text-amber-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>
                The backend engine currently applies <code className="font-mono">RANKING</code> +{' '}
                <code className="font-mono">HIGHEST_SEEDS</code> regardless of enum overrides.
              </span>
            </div>
          )}
        </section>
      </div>

      {/* Seeded Order Table / Manual Reorder */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              Seed Order Preview ({method})
            </h3>
            <p className="text-xs text-slate-400">
              {method === 'MANUAL'
                ? 'Drag rows or use the Up/Down buttons to set manual seed order.'
                : method === 'RANKING'
                  ? 'Sorted ascending by getRankingValue() (lower numeric rank = higher seed).'
                  : method === 'RANDOM'
                    ? 'Client-side randomized seed order preview.'
                    : `Top ${hybridProtectedCount} sorted by rankingValue; remaining pool randomized in preview.`}
            </p>
          </div>
          {hasTeams && method === 'RANKING' && (
            <span className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] text-amber-200">
              Note: Teams have backend <code className="font-mono">rankingValue = 0</code>
            </span>
          )}
        </div>

        {participants.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-[#1E293B] p-8 text-center text-xs text-slate-400">
            No participants to seed.{' '}
            <Link to="/participants" className="text-[#00D4FF] underline">
              Add participants first
            </Link>
            .
          </div>
        ) : (
          <div className="mt-4 space-y-2">
            {seededParticipants.map((p, index) => {
              const seedNumber = index + 1;
              const isManual = method === 'MANUAL';
              const isProtectedHybrid = method === 'HYBRID' && index < hybridProtectedCount;

              return (
                <div
                  key={p.id}
                  draggable={isManual}
                  onDragStart={() => isManual && setDraggedId(p.id)}
                  onDragOver={(e) => {
                    if (isManual) e.preventDefault();
                  }}
                  onDrop={() => isManual && handleDropOnItem(p.id)}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                    draggedId === p.id
                      ? 'border-[#00D4FF] bg-[#0F1E36] opacity-75'
                      : 'border-[#1E293B] bg-[#080D18]'
                  } ${isManual ? 'cursor-grab active:cursor-grabbing' : ''}`}
                >
                  <div className="flex items-center gap-3">
                    {isManual && <GripVertical className="h-4 w-4 text-slate-500" />}
                    <span className="flex h-6 w-12 items-center justify-center rounded-md border border-[#00D4FF]/35 bg-[#00D4FF]/10 font-mono text-[11px] font-bold tabular-nums text-[#00D4FF]">
                      Seed {seedNumber}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-white">{p.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">#{p.id}</span>
                        <span className="rounded border border-[#1E293B] bg-[#0D1424] px-1.5 py-0.5 text-[10px] font-mono text-slate-300">
                          {p.type}
                        </span>
                        {isProtectedHybrid && (
                          <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono text-emerald-300">
                            Protected Top Seed
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        getRankingValue(): {getBackendRankingValue(p)}
                        {p.type === 'PLAYER' ? ` • Rating: ${p.rating}` : ' (Team fixed at 0 in backend)'}
                      </div>
                    </div>
                  </div>

                  {isManual && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveManualItem(index, -1)}
                        aria-label={`Move ${p.name} up`}
                        className="rounded-lg border border-[#1E293B] bg-[#0D1424] p-1.5 text-slate-300 hover:border-[#00D4FF]/50 hover:text-[#00D4FF] disabled:opacity-40"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === seededParticipants.length - 1}
                        onClick={() => moveManualItem(index, 1)}
                        aria-label={`Move ${p.name} down`}
                        className="rounded-lg border border-[#1E293B] bg-[#0D1424] p-1.5 text-slate-300 hover:border-[#00D4FF]/50 hover:text-[#00D4FF] disabled:opacity-40"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* PART C — BYE Allocation Preview */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">BYE Allocation &amp; Matchup Preview</h3>
            <p className="text-xs text-slate-400">
              Preview only — confirmed fixtures are generated by the engine in Phase 5.
            </p>
          </div>
          <FormatBadge format={selectedTournament.rules.format} />
        </div>

        <div className="mt-4 rounded-xl border border-cyan-500/25 bg-cyan-950/15 p-4 text-xs text-slate-200">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00D4FF]" />
            <div>
              <div className="font-semibold text-[#00D4FF]">{formatByeSummary.title}</div>
              <p className="mt-1 text-slate-300">{formatByeSummary.details}</p>
            </div>
          </div>
        </div>

        {selectedTournament.rules.format === 'SINGLE_ELIMINATION' && (
          <div className="mt-5 space-y-5">
            {participants.length < 2 ? (
              <div className="rounded-xl border border-dashed border-[#1E293B] p-6 text-center text-xs text-slate-400">
                Add at least 2 participants to compute Single Elimination bracket size and BYEs.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
                    <div className="text-[11px] text-slate-400">Participants (N)</div>
                    <div className="mt-1 tabular-nums text-xl font-bold text-white">
                      {singleElimPreview.participantCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
                    <div className="text-[11px] text-slate-400">Next Power of 2 (K)</div>
                    <div className="mt-1 tabular-nums text-xl font-bold text-[#00D4FF]">
                      {singleElimPreview.bracketSize}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
                    <div className="text-[11px] text-slate-400">BYEs (K − N)</div>
                    <div className="mt-1 tabular-nums text-xl font-bold text-amber-300">
                      {singleElimPreview.byeCount}
                    </div>
                  </div>
                  <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
                    <div className="text-[11px] text-slate-400">Knockout Rounds</div>
                    <div className="mt-1 tabular-nums text-xl font-bold text-white">
                      {singleElimPreview.numberOfRounds}
                    </div>
                  </div>
                </div>

                {/* First-Round Matchups Preview */}
                <div>
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Round 1 Bracket Positions &amp; Matchups Preview
                  </h4>
                  <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                    {singleElimPreview.round1Matchups.map((m) => (
                      <div
                        key={m.matchNumber}
                        className={`rounded-xl border p-3.5 text-xs ${
                          m.isByeMatch
                            ? 'border-amber-500/30 bg-amber-950/10'
                            : 'border-[#1E293B] bg-[#080D18]'
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-[#1E293B]/80 pb-2">
                          <span className="font-mono font-semibold text-[#00D4FF]">
                            Match {m.matchNumber}
                          </span>
                          {m.isByeMatch ? (
                            <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                              BYE Auto-Advance
                            </span>
                          ) : (
                            <span className="rounded border border-[#1E293B] bg-[#0D1424] px-2 py-0.5 text-[10px] font-mono text-slate-400">
                              Round 1 Fixture
                            </span>
                          )}
                        </div>

                        <div className="mt-2.5 space-y-1.5">
                          {[m.slot1, m.slot2].map((slot) => (
                            <div
                              key={slot.slotIndex}
                              className="flex items-center justify-between rounded-lg border border-[#1E293B]/70 bg-[#0D1424] px-2.5 py-1.5"
                            >
                              <span className="font-mono text-[11px] text-slate-400">
                                Pos {slot.slotIndex + 1} (Seed {slot.seedNumber})
                              </span>
                              {slot.participant ? (
                                <span className="font-semibold text-white">
                                  {slot.participant.name}{' '}
                                  <span className="font-mono text-[10px] text-slate-400">
                                    #{slot.participant.id}
                                  </span>
                                </span>
                              ) : (
                                <span className="font-mono font-semibold text-amber-300">BYE</span>
                              )}
                            </div>
                          ))}
                        </div>

                        {m.autoAdvanceWinner && (
                          <div className="mt-2 text-[11px] text-emerald-300">
                            Advances to Round 2 automatically: <strong>{m.autoAdvanceWinner.name}</strong>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
