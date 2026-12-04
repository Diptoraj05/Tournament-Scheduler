import { useState } from 'react';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SportSelectorGrid } from '../components/tournaments/SportSelectorGrid';
import { SPORT_CAPABILITIES } from '../types/capabilities';
import type { SportName } from '../types/sports';
import { SPORT_RULE_PROFILES } from '../utils/sportDefaults';

export function SportSelectionPage() {
  const navigate = useNavigate();
  const [selectedSport, setSelectedSport] = useState<SportName>('Badminton');

  const activeCap = SPORT_CAPABILITIES.find((s) => s.sportName === selectedSport)!;
  const activeProfile = SPORT_RULE_PROFILES[selectedSport];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Sport Selection &amp; Rule Contracts
          </h2>
          <p className="text-xs text-slate-400">
            Browse all 7 sports supported by <code className="font-mono">python_engine/sports/registry.py</code> and C++ <code className="font-mono">BadmintonMatch</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            navigate('/tournaments/new', { state: { preselectedSport: selectedSport } })
          }
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.25)] transition hover:brightness-110"
        >
          <span>Create {selectedSport} Tournament</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      <SportSelectorGrid selectedSport={selectedSport} onSelect={setSelectedSport} />

      <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex items-center gap-2 border-b border-[#1E293B] pb-3">
          <ShieldCheck className="h-4 w-4 text-[#00D4FF]" />
          <h3 className="text-sm font-semibold text-white">
            {selectedSport} — Verified Backend Profile
          </h3>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
          <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
            <div className="text-slate-400">Score Payload Contract</div>
            <div className="mt-1 font-mono text-[#00D4FF]">{activeCap.scoreContractSummary}</div>
          </div>
          <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
            <div className="text-slate-400">Default Timing &amp; Format</div>
            <div className="mt-1 text-slate-200">
              {activeProfile.defaultMatchFormat} • {activeCap.defaultMatchDurationMinutes}m match /{' '}
              {activeCap.defaultRestMinutes}m rest
            </div>
          </div>
          <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
            <div className="text-slate-400">Validator Implementation</div>
            <div className="mt-1 text-slate-200">{activeProfile.validatorNote}</div>
          </div>
        </div>
      </section>
    </div>
  );
}
