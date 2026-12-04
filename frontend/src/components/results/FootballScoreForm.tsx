import type { FootballScoreData } from '../../types/sports';

interface FootballScoreFormProps {
  p1Name: string;
  p2Name: string;
  allowDraws: boolean;
  value: FootballScoreData;
  onChange: (next: FootballScoreData) => void;
}

export function FootballScoreForm({
  p1Name,
  p2Name,
  allowDraws,
  value,
  onChange,
}: FootballScoreFormProps) {
  const hasEt = value.extra_time !== undefined;
  const hasPens = value.penalties !== undefined;

  const toggleEt = (enabled: boolean) => {
    if (enabled) {
      onChange({ ...value, extra_time: { goals1: 0, goals2: 0 } });
    } else {
      const { extra_time: _, ...rest } = value;
      onChange(rest);
    }
  };

  const togglePens = (enabled: boolean) => {
    if (enabled) {
      onChange({ ...value, penalties: { goals1: 0, goals2: 0 } });
    } else {
      const { penalties: _, ...rest } = value;
      onChange(rest);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">90m Regulation Goals</span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
            allowDraws
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
          }`}
        >
          {allowDraws ? 'Draws Allowed' : 'Knockout: Winner Required'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-4 sm:grid-cols-2">
        <div>
          <label className="block truncate text-[11px] font-medium text-slate-300">
            {p1Name} Goals
          </label>
          <input
            type="number"
            min={0}
            aria-label={`${p1Name} regulation goals`}
            value={value.goals1}
            onChange={(e) =>
              onChange({ ...value, goals1: Math.max(0, parseInt(e.target.value, 10) || 0) })
            }
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>
        <div>
          <label className="block truncate text-[11px] font-medium text-slate-300">
            {p2Name} Goals
          </label>
          <input
            type="number"
            min={0}
            aria-label={`${p2Name} regulation goals`}
            value={value.goals2}
            onChange={(e) =>
              onChange({ ...value, goals2: Math.max(0, parseInt(e.target.value, 10) || 0) })
            }
            className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-2 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-4">
        <label className="inline-flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={hasEt}
            onChange={(e) => toggleEt(e.target.checked)}
            className="h-4 w-4 accent-[#00D4FF]"
          />
          <span>Extra Time Played</span>
        </label>

        <label className="inline-flex items-center gap-2 text-slate-300">
          <input
            type="checkbox"
            checked={hasPens}
            onChange={(e) => togglePens(e.target.checked)}
            className="h-4 w-4 accent-[#00D4FF]"
          />
          <span>Penalty Shootout</span>
        </label>
      </div>

      {hasEt && value.extra_time && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-slate-400">{p1Name} Extra-Time Goals</label>
            <input
              type="number"
              min={0}
              value={value.extra_time.goals1}
              onChange={(e) =>
                onChange({
                  ...value,
                  extra_time: {
                    ...value.extra_time!,
                    goals1: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400">{p2Name} Extra-Time Goals</label>
            <input
              type="number"
              min={0}
              value={value.extra_time.goals2}
              onChange={(e) =>
                onChange({
                  ...value,
                  extra_time: {
                    ...value.extra_time!,
                    goals2: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
        </div>
      )}

      {hasPens && value.penalties && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-amber-200">{p1Name} Penalties</label>
            <input
              type="number"
              min={0}
              value={value.penalties.goals1}
              onChange={(e) =>
                onChange({
                  ...value,
                  penalties: {
                    ...value.penalties!,
                    goals1: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-amber-200">{p2Name} Penalties</label>
            <input
              type="number"
              min={0}
              value={value.penalties.goals2}
              onChange={(e) =>
                onChange({
                  ...value,
                  penalties: {
                    ...value.penalties!,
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
