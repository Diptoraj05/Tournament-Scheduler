import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import type { Participant, Round } from '../../types/tournament';
import { MatchCard } from './MatchCard';

interface RoundListFixturesViewProps {
  format: 'ROUND_ROBIN' | 'SWISS' | 'GROUP_STAGE';
  rounds: Round[];
  participantMap: Map<number, Participant>;
  pairingWarnings?: string[];
  swissConfiguredRounds?: number;
  canCallBackendNextRound?: boolean;
  onGenerateNextRound?: () => void;
  nextRoundLoading?: boolean;
}

export function RoundListFixturesView({
  format,
  rounds,
  participantMap,
  pairingWarnings = [],
  swissConfiguredRounds = 0,
  canCallBackendNextRound = false,
  onGenerateNextRound,
  nextRoundLoading = false,
}: RoundListFixturesViewProps) {
  const [selectedRoundId, setSelectedRoundId] = useState<number | 'ALL'>('ALL');

  const currentRound = rounds[rounds.length - 1];
  const currentRoundComplete =
    currentRound !== undefined &&
    currentRound.matches.length > 0 &&
    currentRound.matches.every((m) => m.status === 'COMPLETED' || m.status === 'CANCELLED');

  const visibleRounds =
    selectedRoundId === 'ALL'
      ? rounds
      : rounds.filter((r) => r.roundId === selectedRoundId);

  return (
    <div className="space-y-4">
      {/* Swiss Header & Next Round Action */}
      {format === 'SWISS' && (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-[#1E293B] bg-[#0B1220] p-4 sm:flex-row sm:items-center">
          <div className="space-y-1 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">
                Current Swiss Round: {rounds.length}
                {swissConfiguredRounds > 0 ? ` / ${swissConfiguredRounds}` : ''}
              </span>
              {currentRound && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono ${
                    currentRoundComplete
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                      : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                  }`}
                >
                  {currentRoundComplete ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <Clock className="h-3 w-3" />
                  )}
                  {currentRoundComplete ? 'Round Complete' : 'Matches Pending'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Swiss generates rounds incrementally after every match in the previous round finishes.
            </p>
          </div>

          <div className="flex flex-col items-start gap-1 sm:items-end">
            <button
              type="button"
              disabled={!canCallBackendNextRound || !currentRoundComplete || nextRoundLoading}
              onClick={onGenerateNextRound}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>{nextRoundLoading ? 'Generating...' : 'Generate Next Round'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] text-slate-400">
              {!canCallBackendNextRound
                ? 'Requires live FastAPI bridge (Python SwissSystem)'
                : !currentRoundComplete
                  ? 'Complete all matches in current round first'
                  : 'Ready to invoke python -m python_engine.cli generate-next-round'}
            </span>
          </div>
        </div>
      )}

      {/* Swiss Pairing Warnings */}
      {format === 'SWISS' && pairingWarnings.length > 0 && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-950/20 p-3.5 text-xs text-amber-200">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Swiss Pairing Warnings</span>
          </div>
          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[11px]">
            {pairingWarnings.map((w, idx) => (
              <li key={`${w}-${idx}`}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Round Filter Tabs */}
      {rounds.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedRoundId('ALL')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              selectedRoundId === 'ALL'
                ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
            }`}
          >
            All Rounds ({rounds.length})
          </button>
          {rounds.map((r) => (
            <button
              key={r.roundId}
              type="button"
              onClick={() => setSelectedRoundId(r.roundId)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                selectedRoundId === r.roundId
                  ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                  : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
              }`}
            >
              {r.roundName}
            </button>
          ))}
        </div>
      )}

      {/* Rounds */}
      <div className="space-y-4">
        {visibleRounds.map((round) => {
          const completedCount = round.matches.filter((m) => m.status === 'COMPLETED').length;
          return (
            <div
              key={round.roundId}
              className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-2.5">
                <div>
                  <h4 className="text-sm font-bold text-white">{round.roundName}</h4>
                  <div className="font-mono text-[10px] text-slate-400">
                    Round #{round.roundNumber} • {round.bracketType}
                  </div>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-slate-300">
                  {completedCount}/{round.matches.length} completed
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {round.matches.map((m) => (
                  <MatchCard
                    key={m.matchId}
                    match={m}
                    participantMap={participantMap}
                    showDependencies={false}
                    labelMode={format === 'ROUND_ROBIN' ? 'home-away' : 'versus'}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
