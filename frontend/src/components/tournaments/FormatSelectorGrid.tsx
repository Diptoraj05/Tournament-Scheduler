import { AlertTriangle, CheckCircle2, GitBranch, Repeat } from 'lucide-react';
import { FORMAT_CAPABILITIES } from '../../types/capabilities';
import type { TournamentFormat } from '../../types/enums';
import { EngineOriginBadge } from '../common/StatusBadge';

interface FormatSelectorGridProps {
  selectedFormat: TournamentFormat | '';
  onSelect: (format: TournamentFormat) => void;
}

export function FormatSelectorGrid({ selectedFormat, onSelect }: FormatSelectorGridProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {FORMAT_CAPABILITIES.map((fmt) => {
        const isSelected = selectedFormat === fmt.format;
        return (
          <button
            key={fmt.format}
            type="button"
            onClick={() => onSelect(fmt.format)}
            className={`flex flex-col justify-between rounded-2xl border p-5 text-left transition ${
              isSelected
                ? 'border-[#00D4FF] bg-[#0F1E36] shadow-[0_0_28px_rgba(0,212,255,0.16)]'
                : 'border-[#1E293B] bg-[#0B1220] hover:border-slate-600 hover:bg-[#0F172A]'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h4 className="text-base font-bold text-white">{fmt.label}</h4>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-400">{fmt.format}</div>
                </div>
                {isSelected && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#00D4FF]" />}
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{fmt.description}</p>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <EngineOriginBadge origin={fmt.authoritativeEngine} />
                <span className="rounded border border-[#1E293B] bg-[#080D18] px-2 py-0.5 text-[10px] font-mono text-slate-300">
                  main: {fmt.mainBranchSupport}
                </span>
                <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  phase-8: {fmt.phase8Support}
                </span>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-[#1E293B] pt-3 text-[11px]">
              <div className="flex flex-wrap items-center gap-3 text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5 text-[#00D4FF]" />
                  {fmt.supportsIncrementalRounds ? 'Multi-stage / Incremental' : 'Full Bracket Upfront'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Repeat className="h-3.5 w-3.5 text-[#00D4FF]" />
                  {fmt.supportsDraws ? 'Supports Draws (Sport Dependent)' : 'Elimination (No Draws)'}
                </span>
              </div>

              {fmt.caveats.length > 0 && (
                <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/20 bg-amber-950/15 px-2.5 py-2 text-[11px] text-amber-200/90">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{fmt.caveats[0]}</span>
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
