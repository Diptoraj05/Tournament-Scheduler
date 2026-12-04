import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Cpu,
  GitFork,
  Info,
  ListOrdered,
  Play,
  Plus,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DoubleEliminationView } from '../components/brackets/DoubleEliminationView';
import { KnockoutBracketView } from '../components/brackets/KnockoutBracketView';
import { RoundListFixturesView } from '../components/brackets/RoundListFixturesView';
import {
  EngineOriginBadge,
  FormatBadge,
  TournamentStatusBadge,
} from '../components/common/StatusBadge';
import { useTournaments } from '../state/TournamentContext';
import { FORMAT_CAPABILITIES } from '../types/capabilities';
import type { Participant } from '../types/tournament';
import { isGroupStageComplete } from '../utils/fixturePreview';

export function FixturesBracketsPage() {
  const {
    selectedTournament,
    adapterMode,
    generateTournamentFixtures,
    generateTournamentNextRound,
  } = useTournaments();

  const [generating, setGenerating] = useState(false);
  const [nextRoundLoading, setNextRoundLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeGroupTab, setActiveGroupTab] = useState<number | 'ALL'>('ALL');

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
        <GitFork className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Create or select a tournament first to inspect or generate fixtures.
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
  const formatCap = FORMAT_CAPABILITIES.find((c) => c.format === format);
  const hasFixtures =
    format === 'GROUP_KNOCKOUT'
      ? selectedTournament.groups.length > 0 || selectedTournament.rounds.length > 0
      : selectedTournament.rounds.length > 0;

  const fixtureOrigin =
    selectedTournament.rules.customRules?.fixtureOrigin === 'fastapi-bridge'
      ? 'fastapi-bridge'
      : 'mock-preview';
  const authoritativeEngineLabel =
    selectedTournament.rules.customRules?.authoritativeEngine === 'cpp-native'
      ? 'Live C++ Engine (TournamentEngineCli)'
      : 'Live Python Engine (python_engine.cli)';

  const pairingWarnings = Array.isArray(selectedTournament.rules.customRules?.pairing_warnings)
    ? (selectedTournament.rules.customRules?.pairing_warnings as string[])
    : [];

  const handleGenerate = async () => {
    setError(null);
    setGenerating(true);
    const res = await generateTournamentFixtures(selectedTournament);
    setGenerating(false);
    if (!res.success) {
      setError(res.error);
    }
  };

  const handleNextRound = async () => {
    setError(null);
    setNextRoundLoading(true);
    const res = await generateTournamentNextRound(selectedTournament);
    setNextRoundLoading(false);
    if (!res.success) {
      setError(res.error);
    }
  };

  const groupStageDone = isGroupStageComplete(selectedTournament);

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
            {formatCap && <EngineOriginBadge origin={formatCap.authoritativeEngine} />}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>{selectedTournament.sport}</span>
            <span>•</span>
            <span>{selectedTournament.participants.length} entrants</span>
            {hasFixtures && (
              <>
                <span>•</span>
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                    fixtureOrigin === 'fastapi-bridge'
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  <Cpu className="h-3 w-3" />
                  {fixtureOrigin === 'fastapi-bridge'
                    ? authoritativeEngineLabel
                    : 'Mock Preview Fixtures (Local UI)'}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/seeding"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs font-medium text-slate-200 hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
          >
            <span>Seeding &amp; BYEs</span>
          </Link>
          {format === 'GROUP_KNOCKOUT' && (
            <Link
              to="/groups"
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/20"
            >
              <ListOrdered className="h-3.5 w-3.5" />
              <span>Group Management</span>
            </Link>
          )}
          <button
            type="button"
            disabled={generating || selectedTournament.participants.length < 2}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {generating
                ? 'Generating...'
                : adapterMode === 'mock-preview'
                  ? hasFixtures
                    ? 'Regenerate Preview (Mock)'
                    : 'Generate Preview Fixtures (Mock)'
                  : 'Generate via Backend'}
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

      {/* Empty States */}
      {selectedTournament.participants.length < 2 ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-slate-500" />
          <h3 className="mt-3 text-sm font-semibold text-white">Not Enough Participants</h3>
          <p className="mt-1 text-xs text-slate-400">
            Register at least 2 participants before generating {format.replace(/_/g, ' ')} fixtures.
          </p>
          <Link
            to="/participants"
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <span>Add Participants</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      ) : !hasFixtures ? (
        <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
          <GitFork className="mx-auto h-9 w-9 text-slate-500" />
          <h3 className="mt-3 text-sm font-semibold text-white">No Fixtures Generated Yet</h3>
          <p className="mx-auto mt-1 max-w-lg text-xs text-slate-400">
            {adapterMode === 'mock-preview'
              ? 'Click "Generate Preview Fixtures (Mock)" to build initial structural brackets/pairings locally using the exact backend slot & BYE topology. No fake match results are invented.'
              : 'Click "Generate via Backend" to invoke the FastAPI bridge.'}
          </p>
          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate()}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {adapterMode === 'mock-preview'
                ? 'Generate Preview Fixtures (Mock)'
                : 'Generate via Backend'}
            </span>
          </button>
        </div>
      ) : (
        <>
          {/* Format-Specific Renderers */}
          {format === 'SINGLE_ELIMINATION' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
              <KnockoutBracketView
                rounds={selectedTournament.rounds}
                participantMap={participantMap}
                title="Single Elimination Bracket"
              />
            </div>
          )}

          {format === 'DOUBLE_ELIMINATION' && (
            <DoubleEliminationView
              rounds={selectedTournament.rounds}
              participantMap={participantMap}
              allowGrandFinalReset={selectedTournament.rules.allowGrandFinalReset}
            />
          )}

          {format === 'ROUND_ROBIN' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
              <RoundListFixturesView
                format="ROUND_ROBIN"
                rounds={selectedTournament.rounds}
                participantMap={participantMap}
              />
            </div>
          )}

          {format === 'SWISS' && (
            <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
              <RoundListFixturesView
                format="SWISS"
                rounds={selectedTournament.rounds}
                participantMap={participantMap}
                pairingWarnings={pairingWarnings}
                swissConfiguredRounds={selectedTournament.rules.swissRounds}
                canCallBackendNextRound={adapterMode === 'fastapi-bridge'}
                onGenerateNextRound={() => void handleNextRound()}
                nextRoundLoading={nextRoundLoading}
              />
            </div>
          )}

          {format === 'GROUP_KNOCKOUT' && (
            <div className="space-y-6">
              {/* Stage 1: Group Stage Fixtures */}
              <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E293B] pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Stage 1 — Group Stage Fixtures ({selectedTournament.groups.length} Groups)
                    </h3>
                    <p className="text-xs text-slate-400">
                      Top {selectedTournament.rules.qualifiersPerGroup} per group qualify for the Knockout Stage.
                    </p>
                  </div>
                  <Link
                    to="/groups"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1.5 text-xs font-semibold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                  >
                    <ListOrdered className="h-3.5 w-3.5" />
                    <span>Open Group Standings</span>
                  </Link>
                </div>

                {selectedTournament.groups.length > 0 ? (
                  <>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveGroupTab('ALL')}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                          activeGroupTab === 'ALL'
                            ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                            : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                        }`}
                      >
                        All Groups
                      </button>
                      {selectedTournament.groups.map((g) => (
                        <button
                          key={g.groupId}
                          type="button"
                          onClick={() => setActiveGroupTab(g.groupId)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                            activeGroupTab === g.groupId
                              ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                              : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                          }`}
                        >
                          {g.groupName}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-5">
                      {selectedTournament.groups
                        .filter((g) => activeGroupTab === 'ALL' || g.groupId === activeGroupTab)
                        .map((group) => (
                          <div
                            key={group.groupId}
                            className="rounded-xl border border-[#1E293B] bg-[#080D18]/70 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between">
                              <h4 className="text-sm font-bold text-[#00D4FF]">{group.groupName}</h4>
                              <span className="font-mono text-[11px] text-slate-400">
                                {group.participants.length} entrants • {group.rounds.length} round(s)
                              </span>
                            </div>

                            {group.rounds.length > 0 ? (
                              <RoundListFixturesView
                                format="GROUP_STAGE"
                                rounds={group.rounds}
                                participantMap={participantMap}
                              />
                            ) : (
                              <p className="text-xs text-slate-400">
                                No fixtures generated inside {group.groupName}.
                              </p>
                            )}
                          </div>
                        ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-slate-400">No groups available.</p>
                )}
              </section>

              {/* Stage 2: Knockout Bracket */}
              <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Stage 2 — Knockout Stage Bracket
                    </h3>
                    <p className="text-xs text-slate-400">
                      Cross-seeded Single Elimination bracket generated once all group matches finish.
                    </p>
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
                      selectedTournament.rounds.length > 0
                        ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                        : groupStageDone
                          ? 'border-cyan-500/40 bg-cyan-500/10 text-[#00D4FF]'
                          : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    }`}
                  >
                    {selectedTournament.rounds.length > 0
                      ? 'Knockout Active'
                      : groupStageDone
                        ? 'Ready for Knockout Generation'
                        : 'Awaiting Group Stage Completion'}
                  </span>
                </div>

                {selectedTournament.rounds.length > 0 ? (
                  <KnockoutBracketView
                    rounds={selectedTournament.rounds}
                    participantMap={participantMap}
                    title="Knockout Stage"
                  />
                ) : (
                  <div className="flex items-start gap-2.5 rounded-xl border border-dashed border-[#1E293B] bg-[#080D18] p-5 text-xs text-slate-300">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00D4FF]" />
                    <span>
                      Knockout bracket slots are intentionally empty until all Group Stage matches are completed (matching C++ <code className="font-mono">qualifyParticipants()</code> and Python <code className="font-mono">GroupKnockout.generate_knockout_stage()</code>). Match result entry arrives in Phase 6.
                    </span>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
    </div>
  );
}
