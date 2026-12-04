import { AlertCircle, Shield, Trophy } from 'lucide-react';
import type { Participant, Round } from '../../types/tournament';
import { getEffectiveBracketType } from '../../utils/fixturePreview';
import { KnockoutBracketView } from './KnockoutBracketView';
import { MatchCard } from './MatchCard';

interface DoubleEliminationViewProps {
  rounds: Round[];
  participantMap: Map<number, Participant>;
  allowGrandFinalReset: boolean;
}

export function DoubleEliminationView({
  rounds,
  participantMap,
  allowGrandFinalReset,
}: DoubleEliminationViewProps) {
  const wbRounds = rounds.filter((r) => getEffectiveBracketType(r) === 'WINNERS_BRACKET');
  const lbRounds = rounds.filter((r) => getEffectiveBracketType(r) === 'LOSERS_BRACKET');
  const gfRounds = rounds.filter((r) => getEffectiveBracketType(r) === 'GRAND_FINAL');
  const resetRounds = rounds.filter((r) => getEffectiveBracketType(r) === 'RESET_FINAL');

  return (
    <div className="space-y-6">
      {/* Winners Bracket */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Trophy className="h-4 w-4 text-[#00D4FF]" />
          <span className="font-mono text-xs uppercase tracking-wider text-[#00D4FF]">
            WINNERS_BRACKET
          </span>
        </div>
        {wbRounds.length > 0 ? (
          <KnockoutBracketView
            rounds={wbRounds}
            participantMap={participantMap}
            title="Winners Bracket"
          />
        ) : (
          <p className="text-xs text-slate-400">No Winners Bracket rounds available.</p>
        )}
      </div>

      {/* Losers Bracket */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4 text-amber-400" />
          <span className="font-mono text-xs uppercase tracking-wider text-amber-300">
            LOSERS_BRACKET
          </span>
        </div>
        {lbRounds.length > 0 ? (
          <KnockoutBracketView
            rounds={lbRounds}
            participantMap={participantMap}
            title="Losers Bracket (Drop-Down & Elimination)"
          />
        ) : (
          <p className="text-xs text-slate-400">
            No Losers Bracket rounds (e.g., 2-participant bracket goes directly to Grand Final).
          </p>
        )}
      </div>

      {/* Grand Final & Conditional Reset Final */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#0D1424] p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-[#00D4FF]">
              GRAND_FINAL
            </span>
            <span className="text-[11px] text-slate-400">WB Winner vs LB Winner</span>
          </div>
          {gfRounds.length > 0 ? (
            <div className="space-y-3">
              {gfRounds.flatMap((r) =>
                r.matches.map((m) => (
                  <MatchCard key={m.matchId} match={m} participantMap={participantMap} />
                )),
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">Grand Final not generated.</p>
          )}
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-[#0D1424] p-5">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-300">
              RESET_FINAL (Conditional)
            </span>
            <span className="text-[11px] text-slate-400">
              {allowGrandFinalReset ? 'Enabled' : 'Disabled in Rules'}
            </span>
          </div>
          {resetRounds.length > 0 ? (
            <div className="space-y-3">
              {resetRounds.flatMap((r) =>
                r.matches.map((m) => (
                  <MatchCard key={m.matchId} match={m} participantMap={participantMap} />
                )),
              )}
              <div className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-950/15 p-2.5 text-[11px] text-amber-200/90">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  Played only if the Losers Bracket champion defeats the undefeated Winners Bracket champion in the Grand Final.
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              {allowGrandFinalReset
                ? 'Conditional Reset Final not present in current rounds.'
                : 'Grand Final Reset is disabled in TournamentRules.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
