import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Award, RotateCcw } from 'lucide-react';
import type { TieBreakMethod } from '../../types/enums';
import type { Participant, Standing } from '../../types/tournament';
import { assignStandingsRanks, type RankedStandingRow } from '../../utils/standings';

export type StandingsSortColumn =
  | 'official'
  | 'matchesPlayed'
  | 'wins'
  | 'draws'
  | 'losses'
  | 'points'
  | 'gameDifference'
  | 'pointsScored'
  | 'pointDifference'
  | 'buchholzScore'
  | 'sonnebornBergerScore';

interface StandingsTableProps {
  standings: Standing[];
  participantMap: Map<number, Participant>;
  tieBreakMethod: TieBreakMethod;
  showSwissMetrics?: boolean;
  qualifiersHighlightCount?: number;
  title?: string;
}

export function StandingsTable({
  standings,
  participantMap,
  tieBreakMethod,
  showSwissMetrics = false,
  qualifiersHighlightCount = 0,
  title,
}: StandingsTableProps) {
  const [sortCol, setSortCol] = useState<StandingsSortColumn>('official');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const officialRows: RankedStandingRow[] = useMemo(
    () => assignStandingsRanks(standings, tieBreakMethod),
    [standings, tieBreakMethod],
  );

  const displayedRows = useMemo(() => {
    if (sortCol === 'official') return officialRows;
    const copy = [...officialRows];
    copy.sort((a, b) => {
      const av = a.standing[sortCol];
      const bv = b.standing[sortCol];
      if (av !== bv) {
        return sortDir === 'desc' ? bv - av : av - bv;
      }
      return a.rank - b.rank;
    });
    return copy;
  }, [officialRows, sortCol, sortDir]);

  const toggleColumn = (col: StandingsSortColumn) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
  };

  const renderSortIcon = (col: StandingsSortColumn) => {
    if (sortCol !== col) return <ArrowUpDown className="h-3 w-3 opacity-45" />;
    return sortDir === 'desc' ? (
      <ArrowDown className="h-3 w-3 text-[#00D4FF]" />
    ) : (
      <ArrowUp className="h-3 w-3 text-[#00D4FF]" />
    );
  };

  return (
    <div className="space-y-3">
      {(title || sortCol !== 'official') && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {title ? <h4 className="text-sm font-bold text-white">{title}</h4> : <span />}
          {sortCol !== 'official' && (
            <button
              type="button"
              onClick={() => setSortCol('official')}
              className="inline-flex items-center gap-1 rounded-lg border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#00D4FF] hover:bg-[#00D4FF]/20"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Reset to Official Tie-Break Order</span>
            </button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[#1E293B] bg-[#080D18]">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-[#1E293B] bg-[#0B1220] text-[10px] uppercase tracking-wider text-slate-400">
              <th className="px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => setSortCol('official')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>Pos</span>
                </button>
              </th>
              <th className="px-3 py-2.5">Participant / Team</th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('matchesPlayed')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>P</span>
                  {renderSortIcon('matchesPlayed')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('wins')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>W</span>
                  {renderSortIcon('wins')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('draws')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>D</span>
                  {renderSortIcon('draws')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('losses')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>L</span>
                  {renderSortIcon('losses')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('points')}
                  className="inline-flex items-center gap-1 text-[#00D4FF] hover:text-white"
                >
                  <span>Pts</span>
                  {renderSortIcon('points')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">GW-GL</th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('gameDifference')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>GD</span>
                  {renderSortIcon('gameDifference')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('pointsScored')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>PF-PA</span>
                  {renderSortIcon('pointsScored')}
                </button>
              </th>
              <th className="px-2.5 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleColumn('pointDifference')}
                  className="inline-flex items-center gap-1 hover:text-white"
                >
                  <span>PD</span>
                  {renderSortIcon('pointDifference')}
                </button>
              </th>
              {showSwissMetrics && (
                <>
                  <th className="px-2.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleColumn('buchholzScore')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>Buchholz</span>
                      {renderSortIcon('buchholzScore')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => toggleColumn('sonnebornBergerScore')}
                      className="inline-flex items-center gap-1 hover:text-white"
                    >
                      <span>SB</span>
                      {renderSortIcon('sonnebornBergerScore')}
                    </button>
                  </th>
                  <th className="px-2.5 py-2.5 text-right">BYEs</th>
                </>
              )}
            </tr>
          </thead>

          <tbody className="divide-y divide-[#1E293B]/70">
            {displayedRows.map(({ standing: s, rank, isTied }, rowIdx) => {
              const pInfo = participantMap.get(s.participantId);
              const qualifies =
                qualifiersHighlightCount > 0 &&
                sortCol === 'official' &&
                rowIdx < qualifiersHighlightCount;

              return (
                <tr
                  key={s.participantId}
                  className={`transition hover:bg-[#0F1B33]/60 ${
                    qualifies ? 'bg-emerald-950/15' : ''
                  }`}
                >
                  <td className="px-3 py-2.5 font-mono tabular-nums">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`inline-flex h-6 min-w-6 items-center justify-center rounded px-1.5 text-[11px] font-bold ${
                          qualifies
                            ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                            : rank === 1
                              ? 'border border-[#00D4FF]/40 bg-[#00D4FF]/15 text-[#00D4FF]'
                              : 'text-slate-300'
                        }`}
                      >
                        {isTied ? `=${rank}` : rank}
                      </span>
                      {isTied && (
                        <span className="rounded border border-amber-500/30 bg-amber-500/10 px-1 py-0.5 text-[9px] text-amber-300">
                          TIED
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white">
                        {pInfo ? pInfo.name : `Participant #${s.participantId}`}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        #{s.participantId}
                      </span>
                      {pInfo && (
                        <span className="rounded border border-[#1E293B] bg-[#0D1424] px-1.5 py-0.5 text-[9px] font-mono text-slate-400">
                          {pInfo.type}
                        </span>
                      )}
                      {qualifies && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-mono text-emerald-300">
                          <Award className="h-2.5 w-2.5" />
                          QUALIFIES
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {s.matchesPlayed}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-emerald-300">
                    {s.wins}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {s.draws}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-rose-300">
                    {s.losses}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono font-bold tabular-nums text-[#00D4FF]">
                    {s.points}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {s.gamesWon}-{s.gamesLost}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                    {s.gameDifference > 0 ? `+${s.gameDifference}` : s.gameDifference}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-300">
                    {s.pointsScored}-{s.pointsConceded}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-200">
                    {s.pointDifference > 0 ? `+${s.pointDifference}` : s.pointDifference}
                  </td>
                  {showSwissMetrics && (
                    <>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-300">
                        {s.buchholzScore}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-amber-200">
                        {s.sonnebornBergerScore}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-400">
                        {s.byeCount}
                      </td>
                    </>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
