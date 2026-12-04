import { CheckCircle2, Clock, ShieldCheck, Timer } from 'lucide-react';
import { SPORT_CAPABILITIES } from '../../types/capabilities';
import type { SportName } from '../../types/sports';

interface SportSelectorGridProps {
  selectedSport: SportName | '';
  onSelect: (sport: SportName) => void;
}

export function SportSelectorGrid({ selectedSport, onSelect }: SportSelectorGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {SPORT_CAPABILITIES.map((sport) => {
        const isSelected = selectedSport === sport.sportName;
        return (
          <button
            key={sport.sportName}
            type="button"
            onClick={() => onSelect(sport.sportName)}
            className={`group flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
              isSelected
                ? 'border-[#00D4FF] bg-[#0F1E36] shadow-[0_0_28px_rgba(0,212,255,0.16)]'
                : 'border-[#1E293B] bg-[#0B1220] hover:border-slate-600 hover:bg-[#0F172A]'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-white">{sport.sportName}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    {sport.cppNativeSupport && (
                      <span className="rounded border border-indigo-500/35 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-mono text-indigo-300">
                        C++ Native
                      </span>
                    )}
                    {sport.pythonEngineSupport && (
                      <span className="rounded border border-cyan-500/35 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-mono text-[#00D4FF]">
                        Python Registry
                      </span>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-mono ${
                        sport.allowsDrawsByNature
                          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
                          : 'border-slate-700 bg-slate-800/80 text-slate-300'
                      }`}
                    >
                      {sport.allowsDrawsByNature ? 'Draws Allowed' : 'Decisive Winner'}
                    </span>
                  </div>
                </div>

                {isSelected && (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00D4FF]" />
                )}
              </div>

              <p className="mt-3 text-xs leading-relaxed text-slate-300">{sport.rulesSummary}</p>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#1E293B] pt-3 text-[11px]">
              <div className="flex items-center justify-between text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-[#00D4FF]" />
                  Duration: <strong className="tabular-nums text-slate-200">{sport.defaultMatchDurationMinutes}m</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Timer className="h-3.5 w-3.5 text-[#00D4FF]" />
                  Rest: <strong className="tabular-nums text-slate-200">{sport.defaultRestMinutes}m</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5 truncate font-mono text-[10px] text-slate-400">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">{sport.scoreContractSummary}</span>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
