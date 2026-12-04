import type { HockeyScoreData } from '../../types/sports';

interface HockeyScoreFormProps {
  p1Name: string;
  p2Name: string;
  allowDraws: boolean;
  value: HockeyScoreData;
  onChange: (next: HockeyScoreData) => void;
}

export function HockeyScoreForm({
  p1Name,
  p2Name,
  allowDraws,
  value,
  onChange,
}: HockeyScoreFormProps) {
  const periods = value.periods ?? [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ];
  const hasOt = value.overtime !== undefined;
  const hasSo = value.shootout !== undefined;

  const updatePeriod = (idx: number, side: 0 | 1, raw: string) => {
    const val = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    const nextPeriods = periods.map((p, i) =>
      i === idx ? ([side === 0 ? val : p[0], side === 1 ? val : p[1]] as [number, number]) : p,
    );
    const g1 = nextPeriods.reduce((s, p) => s + p[0], 0);
    const g2 = nextPeriods.reduce((s, p) => s + p[1], 0);
    onChange({
      ...value,
      periods: nextPeriods,
      goals1: g1,
      goals2: g2,
    });
  };

  const toggleOt = (enabled: boolean) => {
    if (enabled) {
      onChange({ ...value, overtime: { goals1: 0, goals2: 0 } });
    } else {
      const { overtime: _, ...rest } = value;
      onChange(rest);
    }
  };

  const toggleSo = (enabled: boolean) => {
    if (enabled) {
      onChange({ ...value, shootout: { goals1: 0, goals2: 0 } });
    } else {
      const { shootout: _, ...rest } = value;
      onChange(rest);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">4 Regulation Periods (15m each)</span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
            allowDraws
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
          }`}
        >
          {allowDraws ? 'Draws Allowed' : 'Knockout: OT or Shootout Required'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {periods.map((p, idx) => (
          <div key={idx} className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3">
            <div className="font-mono font-semibold text-[#00D4FF]">Period {idx + 1}</div>
            <div className="mt-2 space-y-2">
              <div>
                <label className="block truncate text-[10px] text-slate-400">{p1Name}</label>
                <input
                  type="number"
                  min={0}
                  aria-label={`Period ${idx + 1} ${p1Name}`}
                  value={p[0]}
                  onChange={(e) => updatePeriod(idx, 0, e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block truncate text-[10px] text-slate-400">{p2Name}</label>
                <input
                  type="number"
                  min={0}
                  aria-label={`Period ${idx + 1} ${p2Name}`}
                  value={p[1]}
                  onChange={(e) => updatePeriod(idx, 1, e.target.value)}
                  className="mt-0.5 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2 py-1 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2.5 font-mono">
        <span className="text-slate-400">Regulation Goals:</span>
        <span className="text-sm font-bold tabular-nums text-[#00D4FF]">
          {p1Name}: {value.goals1 ?? 0} — {p2Name}: {value.goals2 ?? 0}
        </span>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="inline-flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={hasOt}
            onChange={(e) => toggleOt(e.target.checked)}
            className="h-4 w-4 accent-[#00D4FF]"
          />
          <span>Overtime Played</span>
        </label>

        <label className="inline-flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={hasSo}
            onChange={(e) => toggleSo(e.target.checked)}
            className="h-4 w-4 accent-[#00D4FF]"
          />
          <span>Penalty Shootout</span>
        </label>
      </div>

      {hasOt && value.overtime && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-slate-400">{p1Name} Overtime Goals</label>
            <input
              type="number"
              min={0}
              value={value.overtime.goals1}
              onChange={(e) =>
                onChange({
                  ...value,
                  overtime: {
                    ...value.overtime!,
                    goals1: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400">{p2Name} Overtime Goals</label>
            <input
              type="number"
              min={0}
              value={value.overtime.goals2}
              onChange={(e) =>
                onChange({
                  ...value,
                  overtime: {
                    ...value.overtime!,
                    goals2: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>
      )}

      {hasSo && value.shootout && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-amber-200">{p1Name} Shootout</label>
            <input
              type="number"
              min={0}
              value={value.shootout.goals1}
              onChange={(e) =>
                onChange({
                  ...value,
                  shootout: {
                    ...value.shootout!,
                    goals1: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-amber-200">{p2Name} Shootout</label>
            <input
              type="number"
              min={0}
              value={value.shootout.goals2}
              onChange={(e) =>
                onChange({
                  ...value,
                  shootout: {
                    ...value.shootout!,
                    goals2: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>
      )}
    </div>
  );
}
