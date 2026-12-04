import { useState } from 'react';
import { Trophy } from 'lucide-react';
import type { Participant, Round } from '../../types/tournament';
import { MatchCard } from './MatchCard';

interface KnockoutBracketViewProps {
  rounds: Round[];
  participantMap: Map<number, Participant>;
  title?: string;
}

export function KnockoutBracketView({
  rounds,
  participantMap,
  title = 'Knockout Bracket',
}: KnockoutBracketViewProps) {
  const [focusedRoundId, setFocusedRoundId] = useState<number | 'ALL'>('ALL');

  if (rounds.length === 0) {
    return null;
  }

  const finalRound = rounds[rounds.length - 1];
  const finalMatch = finalRound.matches.length === 1 ? finalRound.matches[0] : null;
  const champion =
    finalMatch && finalMatch.status === 'COMPLETED' && finalMatch.winnerId !== -1
      ? participantMap.get(finalMatch.winnerId)
      : undefined;

  const visibleRounds =
    focusedRoundId === 'ALL'
      ? rounds
      : rounds.filter((r) => r.roundId === focusedRoundId);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="text-xs text-slate-400">
            {rounds.length} round(s) • Scroll horizontally for deeper brackets.
          </p>
        </div>

        {/* Round Navigation Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFocusedRoundId('ALL')}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
              focusedRoundId === 'ALL'
                ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
            }`}
          >
            All Rounds
          </button>
          {rounds.map((r) => (
            <button
              key={r.roundId}
              type="button"
              onClick={() => setFocusedRoundId(r.roundId)}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition ${
                focusedRoundId === r.roundId
                  ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                  : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
              }`}
            >
              {r.roundName}
            </button>
          ))}
        </div>
      </div>

      {champion && (
        <div className="flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs">
          <Trophy className="h-5 w-5 text-emerald-400" />
          <div>
            <div className="font-semibold text-emerald-300">Tournament Champion</div>
            <div className="text-sm font-bold text-white">
              {champion.name} <span className="font-mono text-xs text-slate-400">#{champion.id}</span>
            </div>
          </div>
        </div>
      )}

      {/* Horizontally scrollable round columns */}
      <div className="overflow-x-auto pb-2">
        <div className="flex min-w-max items-stretch gap-5">
          {visibleRounds.map((round) => (
            <div
              key={round.roundId}
              className="flex w-72 shrink-0 flex-col rounded-2xl border border-[#1E293B] bg-[#0B1220] p-3.5"
            >
              <div className="flex items-center justify-between border-b border-[#1E293B] pb-2.5">
                <div>
                  <div className="text-xs font-bold text-white">{round.roundName}</div>
                  <div className="font-mono text-[10px] text-slate-400">
                    Round {round.roundNumber} • {round.matches.length} match(es)
                  </div>
                </div>
                <span className="rounded border border-[#1E293B] bg-[#080D18] px-1.5 py-0.5 font-mono text-[10px] text-[#00D4FF]">
                  R{round.roundNumber}
                </span>
              </div>

              <div className="mt-3 flex flex-1 flex-col justify-around gap-3">
                {round.matches.map((match) => (
                  <MatchCard
                    key={match.matchId}
                    match={match}
                    participantMap={participantMap}
                    showDependencies
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
