import { Menu, Plus, Radio, RefreshCw } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useTournaments } from '../../state/TournamentContext';
import { NAV_ITEMS } from './navigation';

interface TopNavProps {
  onOpenMobileMenu: () => void;
}

export function TopNav({ onOpenMobileMenu }: TopNavProps) {
  const location = useLocation();
  const {
    adapterMode,
    setAdapterMode,
    tournaments,
    selectedTournamentId,
    setSelectedTournamentId,
    loading,
    refreshTournaments,
  } = useTournaments();

  const currentNav =
    NAV_ITEMS.find((item) => item.path === location.pathname) ?? NAV_ITEMS[0];

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#1E293B] bg-[#080D18]/90 px-4 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-lg border border-[#1E293B] bg-[#0E172A] p-2 text-slate-300 hover:border-[#00D4FF]/50 hover:text-white lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="truncate text-sm font-semibold text-white sm:text-base">
              {currentNav.label}
            </h1>
            {currentNav.status === 'placeholder' ? (
              <span className="hidden rounded border border-amber-500/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300 sm:inline-block">
                {currentNav.targetPhase} Placeholder
              </span>
            ) : (
              <span className="hidden rounded border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-1.5 py-0.5 text-[10px] font-mono text-[#00D4FF] sm:inline-block">
                Active
              </span>
            )}
          </div>
          <p className="hidden truncate text-[11px] text-slate-400 sm:block">
            Smart Sports Tournament Management &amp; Fixture Generation
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        {/* Active Tournament Selector */}
        <div className="hidden items-center gap-2 md:flex">
          <label htmlFor="active-tournament-select" className="text-[11px] font-medium text-slate-400">
            Active:
          </label>
          <select
            id="active-tournament-select"
            value={selectedTournamentId ?? ''}
            onChange={(e) => setSelectedTournamentId(e.target.value ? Number(e.target.value) : null)}
            disabled={tournaments.length === 0}
            className="max-w-[220px] rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 text-xs text-slate-100 focus:border-[#00D4FF] focus:outline-none disabled:opacity-50"
          >
            {tournaments.length === 0 ? (
              <option value="">No tournaments loaded</option>
            ) : (
              tournaments.map((t) => (
                <option key={t.tournamentId} value={t.tournamentId}>
                  #{t.tournamentId} — {t.name}
                </option>
              ))
            )}
          </select>
        </div>

        {/* Adapter Mode Toggle */}
        <div className="flex items-center rounded-lg border border-[#1E293B] bg-[#0D1424] p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setAdapterMode('mock-preview')}
            className={`rounded-md px-2 py-1 font-medium transition ${
              adapterMode === 'mock-preview'
                ? 'bg-[#00D4FF]/15 text-[#00D4FF]'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Preview
          </button>
          <button
            type="button"
            onClick={() => setAdapterMode('fastapi-bridge')}
            className={`flex items-center gap-1 rounded-md px-2 py-1 font-medium transition ${
              adapterMode === 'fastapi-bridge'
                ? 'bg-blue-500/20 text-blue-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Radio className="h-3 w-3" />
            <span>HTTP API</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => void refreshTournaments()}
          title="Refresh data"
          className="rounded-lg border border-[#1E293B] bg-[#0D1424] p-2 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin text-[#00D4FF]' : ''}`} />
        </button>

        <Link
          to="/tournaments/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-[0_0_18px_rgba(0,212,255,0.28)] transition hover:brightness-110"
        >
          <Plus className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">New Tournament</span>
        </Link>
      </div>
    </header>
  );
}
