import { Plus, Trash2 } from 'lucide-react';
import type { TennisScoreData } from '../../types/sports';

interface TennisScoreFormProps {
  p1Name: string;
  p2Name: string;
  value: TennisScoreData;
  onChange: (next: TennisScoreData) => void;
}

export function TennisScoreForm({ p1Name, p2Name, value, onChange }: TennisScoreFormProps) {
  const sets = value.sets;

  const updateSet = (idx: number, key: 'g1' | 'g2', raw: string) => {
    const num = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    onChange({
      sets: sets.map((s, i) => (i === idx ? { ...s, [key]: num } : s)),
    });
  };

  const addSet = () => {
    if (sets.length >= 3) return;
    onChange({ sets: [...sets, { g1: 0, g2: 0 }] });
  };

  const removeSet = (idx: number) => {
    if (sets.length <= 2) return;
    onChange({ sets: sets.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">
          Best of 3 sets • 6 games win-by-2 (7-5) or 7-6 tie-break
        </span>
        {sets.length < 3 && (
          <button
            type="button"
            onClick={addSet}
            className="inline-flex items-center gap-1 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#00D4FF] hover:bg-[#00D4FF]/20"
          >
            <Plus className="h-3 w-3" />
            <span>Add Set 3</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        {sets.map((s, idx) => (
          <div
            key={idx}
            className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] p-3"
          >
            <div className="col-span-12 font-mono font-semibold text-[#00D4FF] sm:col-span-2">
              Set {idx + 1}
            </div>
            <div className="col-span-5 sm:col-span-4">
              <label className="block truncate text-[10px] text-slate-400">{p1Name} Games</label>
              <input
                type="number"
                min={0}
                max={7}
                aria-label={`Set ${idx + 1} ${p1Name} games`}
                value={s.g1}
                onChange={(e) => updateSet(idx, 'g1', e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="col-span-5 sm:col-span-4">
              <label className="block truncate text-[10px] text-slate-400">{p2Name} Games</label>
              <input
                type="number"
                min={0}
                max={7}
                aria-label={`Set ${idx + 1} ${p2Name} games`}
                value={s.g2}
                onChange={(e) => updateSet(idx, 'g2', e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="col-span-2 flex justify-end">
              {sets.length > 2 && idx === sets.length - 1 && (
                <button
                  type="button"
                  onClick={() => removeSet(idx)}
                  aria-label={`Remove Set ${idx + 1}`}
                  className="rounded-lg border border-[#1E293B] p-1.5 text-rose-400 hover:border-rose-500/40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
