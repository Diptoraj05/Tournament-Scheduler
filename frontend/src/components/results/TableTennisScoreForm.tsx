import { Plus, Trash2 } from 'lucide-react';
import type { TableTennisScoreData } from '../../types/sports';

interface TableTennisScoreFormProps {
  p1Name: string;
  p2Name: string;
  value: TableTennisScoreData;
  onChange: (next: TableTennisScoreData) => void;
}

export function TableTennisScoreForm({
  p1Name,
  p2Name,
  value,
  onChange,
}: TableTennisScoreFormProps) {
  const games = value.games;

  const updateGame = (idx: number, key: 's1' | 's2', raw: string) => {
    const num = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
    onChange({
      games: games.map((g, i) => (i === idx ? { ...g, [key]: num } : g)),
    });
  };

  const addGame = () => {
    if (games.length >= 5) return;
    onChange({ games: [...games, { s1: 0, s2: 0 }] });
  };

  const removeGame = (idx: number) => {
    if (games.length <= 3) return;
    onChange({ games: games.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-slate-300">
          Best of 5 games (first to 3) • 11 points, win by 2, uncapped deuce
        </span>
        {games.length < 5 && (
          <button
            type="button"
            onClick={addGame}
            className="inline-flex items-center gap-1 rounded-lg border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-medium text-[#00D4FF] hover:bg-[#00D4FF]/20"
          >
            <Plus className="h-3 w-3" />
            <span>Add Game {games.length + 1}</span>
          </button>
        )}
      </div>

      <div className="space-y-2">
        {games.map((g, idx) => (
          <div
            key={idx}
            className="grid grid-cols-12 items-center gap-2 rounded-xl border border-[#1E293B] bg-[#080D18] p-3"
          >
            <div className="col-span-12 font-mono font-semibold text-[#00D4FF] sm:col-span-2">
              Game {idx + 1}
            </div>
            <div className="col-span-5 sm:col-span-4">
              <label className="block truncate text-[10px] text-slate-400">{p1Name}</label>
              <input
                type="number"
                min={0}
                aria-label={`Game ${idx + 1} ${p1Name} points`}
                value={g.s1}
                onChange={(e) => updateGame(idx, 's1', e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="col-span-5 sm:col-span-4">
              <label className="block truncate text-[10px] text-slate-400">{p2Name}</label>
              <input
                type="number"
                min={0}
                aria-label={`Game ${idx + 1} ${p2Name} points`}
                value={g.s2}
                onChange={(e) => updateGame(idx, 's2', e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 font-mono text-sm tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="col-span-2 flex justify-end">
              {games.length > 3 && idx === games.length - 1 && (
                <button
                  type="button"
                  onClick={() => removeGame(idx)}
                  aria-label={`Remove Game ${idx + 1}`}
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
