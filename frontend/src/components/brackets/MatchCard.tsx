import { ArrowRight, CheckCircle2, Clock, Radio, Trophy } from 'lucide-react';
import type { MatchStatus } from '../../types/enums';
import type { Match, Participant } from '../../types/tournament';
import { formatScoreSummary, isMatchBye } from '../../utils/fixturePreview';

interface MatchCardProps {
  match: Match;
  participantMap: Map<number, Participant>;
  showDependencies?: boolean;
  labelMode?: 'versus' | 'home-away';
}

const MATCH_STATUS_STYLE: Record<MatchStatus, string> = {
  PENDING: 'border-slate-700 bg-slate-800/70 text-slate-300',
  SCHEDULED: 'border-cyan-500/35 bg-cyan-500/10 text-[#00D4FF]',
  LIVE: 'border-rose-500/45 bg-rose-500/15 text-rose-300',
  COMPLETED: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
  POSTPONED: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
  CANCELLED: 'border-slate-700 bg-slate-900 text-slate-500',
};

function renderParticipantLabel(
  participantId: number,
  sourceMatchId: number,
  isByeMatch: boolean,
  participantMap: Map<number, Participant>,
): { primary: string; secondary?: string; isByeSlot: boolean; isTbd: boolean } {
  if (participantId !== -1) {
    const found = participantMap.get(participantId);
    return {
      primary: found ? found.name : `Participant #${participantId}`,
      secondary: `#${participantId}`,
      isByeSlot: false,
      isTbd: false,
    };
  }
  if (isByeMatch) {
    return { primary: 'BYE', isByeSlot: true, isTbd: false };
  }
  if (sourceMatchId !== -1) {
    return { primary: `Winner of M#${sourceMatchId}`, isByeSlot: false, isTbd: true };
  }
  return { primary: 'TBD', isByeSlot: false, isTbd: true };
}

export function MatchCard({
  match,
  participantMap,
  showDependencies = true,
  labelMode = 'versus',
}: MatchCardProps) {
  const bye = isMatchBye(match);
  const scoreSummary = formatScoreSummary(match.scoreData);

  const p1 = renderParticipantLabel(match.participant1Id, match.sourceMatch1Id, bye, participantMap);
  const p2 = renderParticipantLabel(match.participant2Id, match.sourceMatch2Id, bye, participantMap);

  const p1Won = match.status === 'COMPLETED' && match.winnerId !== -1 && match.winnerId === match.participant1Id;
  const p2Won = match.status === 'COMPLETED' && match.winnerId !== -1 && match.winnerId === match.participant2Id;

  const hasDeps =
    showDependencies &&
    (match.sourceMatch1Id !== -1 ||
      match.sourceMatch2Id !== -1 ||
      match.winnerDestinationMatchId !== -1 ||
      match.loserDestinationMatchId !== -1);

  return (
    <div
      className={`rounded-xl border p-3 text-xs transition ${
        bye
          ? 'border-amber-500/30 bg-amber-950/10'
          : match.status === 'COMPLETED'
            ? 'border-emerald-500/30 bg-[#0A1424]'
            : 'border-[#1E293B] bg-[#080D18]'
      }`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#1E293B]/80 pb-2">
        <div className="flex items-center gap-1.5 font-mono">
          <span className="font-semibold text-[#00D4FF]">M{match.matchId}</span>
          <span className="text-[10px] text-slate-500">(#{match.matchNumber})</span>
          {bye && (
            <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-300">
              BYE
            </span>
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-mono ${MATCH_STATUS_STYLE[match.status]}`}
        >
          {match.status === 'COMPLETED' ? (
            <CheckCircle2 className="h-2.5 w-2.5" />
          ) : match.status === 'LIVE' ? (
            <Radio className="h-2.5 w-2.5 animate-pulse" />
          ) : (
            <Clock className="h-2.5 w-2.5" />
          )}
          {match.status}
        </span>
      </div>

      {/* Slots */}
      <div className="mt-2.5 space-y-1.5">
        {[
          { info: p1, won: p1Won, tag: labelMode === 'home-away' ? 'HOME' : 'P1' },
          { info: p2, won: p2Won, tag: labelMode === 'home-away' ? 'AWAY' : 'P2' },
        ].map(({ info, won, tag }) => (
          <div
            key={tag}
            className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
              won
                ? 'border-emerald-500/45 bg-emerald-500/10 text-white'
                : info.isByeSlot
                  ? 'border-amber-500/25 bg-amber-950/15 text-amber-300'
                  : 'border-[#1E293B]/70 bg-[#0D1424] text-slate-200'
            }`}
          >
            <div className="flex min-w-0 items-center gap-2">
              <span className="font-mono text-[9px] uppercase text-slate-500">{tag}</span>
              <span
                className={`truncate font-medium ${
                  info.isTbd ? 'italic text-slate-400' : info.isByeSlot ? 'font-mono font-bold' : ''
                }`}
              >
                {info.primary}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {info.secondary && (
                <span className="font-mono text-[10px] text-slate-400">{info.secondary}</span>
              )}
              {won && <Trophy className="h-3.5 w-3.5 text-emerald-400" />}
            </div>
          </div>
        ))}
      </div>

      {/* Score summary if present */}
      {scoreSummary && (
        <div className="mt-2 rounded-md border border-[#1E293B] bg-[#0D1424] px-2 py-1 font-mono text-[11px] text-[#00D4FF]">
          Score: {scoreSummary}
        </div>
      )}

      {/* Progression & Dependencies */}
      {hasDeps && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-[#1E293B]/60 pt-1.5 font-mono text-[10px] text-slate-400">
          {(match.sourceMatch1Id !== -1 || match.sourceMatch2Id !== -1) && (
            <span>
              Src:{' '}
              {[
                match.sourceMatch1Id !== -1 ? `M${match.sourceMatch1Id}` : null,
                match.sourceMatch2Id !== -1 ? `M${match.sourceMatch2Id}` : null,
              ]
                .filter(Boolean)
                .join(', ')}
            </span>
          )}
          {match.winnerDestinationMatchId !== -1 && (
            <span className="inline-flex items-center gap-0.5 text-emerald-300/90">
              W <ArrowRight className="h-2.5 w-2.5" /> M{match.winnerDestinationMatchId}
            </span>
          )}
          {match.loserDestinationMatchId !== -1 && (
            <span className="inline-flex items-center gap-0.5 text-amber-300/90">
              L <ArrowRight className="h-2.5 w-2.5" /> M{match.loserDestinationMatchId}
              {match.loserDestinationSlot ? ` (S${match.loserDestinationSlot})` : ''}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
