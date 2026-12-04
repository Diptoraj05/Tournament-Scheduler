import { Plus, Trash2 } from 'lucide-react';
import type { BasketballScoreData } from '../../types/sports';

interface BasketballScoreFormProps {
  p1Name: string;
  p2Name: string;
  value: BasketballScoreData;
  onChange: (next: BasketballScoreData) => void;
}

export function BasketballScoreForm({
  p1Name,
  p2Name,
  value,
  onChange,
}: BasketballScoreFormProps) {
  const quarters = value.quarters ?? [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  const overtimes = value.overtimes ?? [];

  const recalc = (nextQuarters: Array<[number, number]>, nextOvertimes: Array<[number, number]>) => {
    const p1 =
      nextQuarters.reduce((s, q) => s + q[0], 0) +
      nextOvertimes.reduce((s, ot) => s + ot[0], 0);
    const p2 =
      nextQuarters.reduce((s, q) => s + q[1], 0) +
      nextOvertimes.reduce((s, ot) => s + ot[1], 0);
    onChange({
      quarters: nextQuarters,
      overtimes: nextOvertimes,
      points1: p1,
      points2: p2,
      overtime_count: nextOvertimes.length,
    });
  };

  const updateQuarter = (idx: number, side: 0 | 1, raw: string) => {
    const val = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    const nextQ = quarters.map((q, i) =>
      i === idx ? ([side === 0 ? val : q[0], side === 1 ? val : q[1]] as [number, number]) : q,
    );
    recalc(nextQ, overtimes);
  };

  const updateOt = (idx: number, side: 0 | 1, raw: string) => {
    const val = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    const nextOt = overtimes.map((ot, i) =>
      i === idx ? ([side === 0 ? val : ot[0], side === 1 ? val : ot[1]] as [number, number]) : ot,
    );
    recalc(quarters, nextOt);
  };

  const addOt = () => {
    recalc(quarters, [...overtimes, [0, 0]]);
  };

  const removeLastOt = () => {
    if (overtimes.length === 0) return;
    recalc(quarters, overtimes.slice(0, -1));
  };

  const total1 = value.points1 ?? 0;
  const total2 = value.points2 ?? 0;

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">
          4 Quarters + Overtime (Ties disallowed — OT required if level)
        </span>
        <button
          type="button"
          onClick={addOt}
          className="inline-flex items-center gap-1 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#00D4FF] hover:bg-[#00D4FF]/20"
        >
          <Plus className="h-3 w-3" />
          <span>Add Overtime</span>
        </button>
      </div>

      {/* Quarter breakdown */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {quarters.map((q, idx) => (
          <div key={idx} className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3">
            <div className="font-mono font-semibold text-[#00D4FF]">Q{idx + 1}</div>
            <div className="mt-2 space-y-2">
              <div>
                <label className="block truncate text-[10px] text-slate-400">{p1Name}</label>
                <input
                  type="number"
                  min={0}
                  aria-label={`Quarter ${idx + 1} ${p1Name}`}
                  value={q[0]}
                  onChange={(e) => updateQuarter(idx, 0, e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block truncate text-[10px] text-slate-400">{p2Name}</label>
                <input
                  type="number"
                  min={0}
                  aria-label={`Quarter ${idx + 1} ${p2Name}`}
                  value={q[1]}
                  onChange={(e) => updateQuarter(idx, 1, e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Overtimes */}
      {overtimes.length > 0 && (
        <div className="space-y-2">
          {overtimes.map((ot, idx) => (
            <div
              key={idx}
              className="grid grid-cols-12 items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-950/15 p-3"
            >
              <div className="col-span-12 font-mono font-semibold text-amber-300 sm:col-span-2">
                OT {idx + 1}
              </div>
              <div className="col-span-5 sm:col-span-4">
                <label className="block truncate text-[10px] text-amber-200">{p1Name}</label>
                <input
                  type="number"
                  min={0}
                  value={ot[0]}
                  onChange={(e) => updateOt(idx, 0, e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div className="col-span-5 sm:col-span-4">
                <label className="block truncate text-[10px] text-amber-200">{p2Name}</label>
                <input
                  type="number"
                  min={0}
                  value={ot[1]}
                  onChange={(e) => updateOt(idx, 1, e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div className="col-span-2 flex justify-end">
                {idx === overtimes.length - 1 && (
                  <button
                    type="button"
                    onClick={removeLastOt}
                    aria-label={`Remove OT ${idx + 1}`}
                    className="rounded-lg border border-[#1E293B] p-1.5 text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Total Score Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2.5 font-mono">
        <span className="text-slate-400">Computed Total Points:</span>
        <span className="text-sm font-bold tabular-nums text-[#00D4FF]">
          {p1Name}: {total1} — {p2Name}: {total2}
        </span>
      </div>
    </div>
  );
}
