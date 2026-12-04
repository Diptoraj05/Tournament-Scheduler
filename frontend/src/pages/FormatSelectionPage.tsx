import { useState } from 'react';
import { AlertTriangle, ArrowRight, Layers } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { EngineOriginBadge } from '../components/common/StatusBadge';
import { FormatSelectorGrid } from '../components/tournaments/FormatSelectorGrid';
import { FORMAT_CAPABILITIES } from '../types/capabilities';
import type { TournamentFormat } from '../types/enums';

export function FormatSelectionPage() {
  const navigate = useNavigate();
  const [selectedFormat, setSelectedFormat] = useState<TournamentFormat>('SINGLE_ELIMINATION');

  const activeFormat = FORMAT_CAPABILITIES.find((f) => f.format === selectedFormat)!;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Tournament Format Selection
          </h2>
          <p className="text-xs text-slate-400">
            Compare all 5 formats across <code className="font-mono">main</code> and{' '}
            <code className="font-mono">phase-8-group-stage-knockout</code> engines.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            navigate('/tournaments/new', { state: { preselectedFormat: selectedFormat } })
          }
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.25)] transition hover:brightness-110"
        >
          <span>Use {activeFormat.label}</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <FormatSelectorGrid selectedFormat={selectedFormat} onSelect={setSelectedFormat} />

      <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[#00D4FF]" />
            <h3 className="text-sm font-semibold text-white">
              {activeFormat.label} — Engine &amp; Branch Notes
            </h3>
          </div>
          <EngineOriginBadge origin={activeFormat.authoritativeEngine} />
        </div>

        <ul className="mt-3 space-y-2 text-xs text-slate-300">
          {activeFormat.caveats.map((caveat) => (
            <li key={caveat} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{caveat}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
