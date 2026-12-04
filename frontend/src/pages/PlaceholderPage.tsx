import { ArrowLeft, Clock, FileCode2, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTournaments } from '../state/TournamentContext';

interface PlaceholderPageProps {
  title: string;
  targetPhase: string;
  description: string;
  backendContracts: string[];
  caveats?: string[];
}

export function PlaceholderPage({
  title,
  targetPhase,
  description,
  backendContracts,
  caveats = [],
}: PlaceholderPageProps) {
  const { selectedTournament } = useTournaments();

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/10 px-3 py-1 text-xs font-mono text-amber-300">
            <Clock className="h-3.5 w-3.5" />
            <span>Scheduled for {targetPhase} — Placeholder Route</span>
          </div>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Dashboard</span>
          </Link>
        </div>

        <h2 className="mt-4 text-xl font-bold text-white sm:text-2xl">{title}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300">{description}</p>

        {selectedTournament && (
          <div className="mt-4 inline-flex items-center gap-2 rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-1.5 text-xs text-slate-300">
            <Layers className="h-3.5 w-3.5 text-[#00D4FF]" />
            <span>
              Active Context: <strong className="text-white">{selectedTournament.name}</strong> (
              {selectedTournament.sport} • {selectedTournament.rules.format})
            </span>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#00D4FF]">
              <FileCode2 className="h-4 w-4" />
              <span>Aligned Backend Contracts</span>
            </div>
            <ul className="mt-2.5 space-y-1.5 font-mono text-xs text-slate-300">
              {backendContracts.map((contract) => (
                <li key={contract}>• {contract}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Scope &amp; Backend Notes
            </div>
            {caveats.length > 0 ? (
              <ul className="mt-2.5 list-disc space-y-1.5 pl-4 text-xs text-slate-300">
                {caveats.map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 text-xs text-slate-400">
                Ready for UI implementation in {targetPhase} using the typed service layer in{' '}
                <code className="font-mono text-slate-300">src/api/</code>.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
