import type { CricketInningsScore, CricketScoreData } from '../../types/sports';

interface CricketScoreFormProps {
  p1Name: string;
  p2Name: string;
  allowDraws: boolean;
  value: CricketScoreData;
  onChange: (next: CricketScoreData) => void;
}

export function CricketScoreForm({
  p1Name,
  p2Name,
  allowDraws,
  value,
  onChange,
}: CricketScoreFormProps) {
  const hasSuperOver = value.super_over !== undefined;

  const updateInnings = (
    key: 'innings1' | 'innings2',
    field: keyof CricketInningsScore,
    raw: string,
  ) => {
    const parsed =
      field === 'overs'
        ? Math.max(0, parseFloat(raw) || 0)
        : Math.max(0, parseInt(raw, 10) || 0);
    onChange({
      ...value,
      [key]: {
        ...value[key],
        [field]: parsed,
      },
    });
  };

  const toggleSuperOver = (enabled: boolean) => {
    if (enabled) {
      onChange({ ...value, super_over: { runs1: 0, runs2: 0 } });
    } else {
      const { super_over: _, ...rest } = value;
      onChange(rest);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">
          Limited Overs (T20 default: max 20.0 overs, max 10 wickets)
        </span>
        <span
          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono ${
            allowDraws
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-300'
          }`}
        >
          {allowDraws ? 'Ties Allowed' : 'Knockout: Super Over if Tied'}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          { key: 'innings1' as const, label: `Innings 1 — ${p1Name}`, data: value.innings1 },
          { key: 'innings2' as const, label: `Innings 2 — ${p2Name}`, data: value.innings2 },
        ].map(({ key, label, data }) => (
          <div key={key} className="space-y-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
            <div className="font-semibold text-[#00D4FF]">{label}</div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400">Runs</label>
                <input
                  type="number"
                  min={0}
                  aria-label={`${label} runs`}
                  value={data.runs}
                  onChange={(e) => updateInnings(key, 'runs', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400">Wickets (0–10)</label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  aria-label={`${label} wickets`}
                  value={data.wickets}
                  onChange={(e) => updateInnings(key, 'wickets', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400">Overs</label>
                <input
                  type="number"
                  min={0}
                  max={20.5}
                  step="0.1"
                  aria-label={`${label} overs`}
                  value={data.overs}
                  onChange={(e) => updateInnings(key, 'overs', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        ))}
      </div>

      <label className="inline-flex items-center gap-2 text-slate-300">
        <input
          type="checkbox"
          checked={hasSuperOver}
          onChange={(e) => toggleSuperOver(e.target.checked)}
          className="h-4 w-4 accent-[#00D4FF]"
        />
        <span>Super Over Played</span>
      </label>

      {hasSuperOver && value.super_over && (
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 sm:grid-cols-2">
          <div>
            <label className="block text-[11px] text-amber-200">{p1Name} Super Over Runs</label>
            <input
              type="number"
              min={0}
              value={value.super_over.runs1}
              onChange={(e) =>
                onChange({
                  ...value,
                  super_over: {
                    ...value.super_over!,
                    runs1: Math.max(0, parseInt(e.target.value, 10) || 0),
                  },
                })
              }
              className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] text-amber-200">{p2Name} Super Over Runs</label>
            <input
              type="number"
              min={0}
              value={value.super_over.runs2}
              onChange={(e) =>
                onChange({
                  ...value,
                  super_over: {
                    ...value.super_over!,
                    runs2: Math.max(0, parseInt(e.target.value, 10) || 0),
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
