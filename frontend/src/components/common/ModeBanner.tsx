import { AlertTriangle, Cpu, DatabaseZap, RefreshCw } from 'lucide-react';
import { useTournaments } from '../../state/TournamentContext';

export function ModeBanner() {
  const {
    adapterMode,
    error,
    bridgeHealth,
    checkingHealth,
    setAdapterMode,
    refreshTournaments,
  } = useTournaments();

  if (adapterMode === 'mock-preview') {
    return (
      <div className="border-b border-[#00D4FF]/20 bg-[#0A1628]/90 px-4 py-2 text-xs text-slate-300 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cpu className="h-3.5 w-3.5 shrink-0 text-[#00D4FF]" />
            <span>
              <strong className="font-semibold text-[#00D4FF]">Mock Preview Adapter Active</strong> — Running
              client-side preview fixtures aligned with <code className="font-mono text-slate-200">main</code> &amp;{' '}
              <code className="font-mono text-slate-200">phase-8</code> contracts. Offline / demo mode (not
              connected to the live C++/Python engine).
            </span>
          </div>
          <button
            type="button"
            onClick={() => setAdapterMode('fastapi-bridge')}
            className="rounded border border-slate-700 bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-medium text-slate-200 transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
          >
            Connect Live HTTP API
          </button>
        </div>
      </div>
    );
  }

  const isHealthy = !error && bridgeHealth?.status === 'ok';
  const isDegraded = !error && bridgeHealth?.status === 'degraded';
  const storageWarning = bridgeHealth?.storage?.warning;

  return (
    <div
      className={`border-b px-4 py-2 text-xs sm:px-6 ${
        error || isDegraded
          ? 'border-amber-500/30 bg-amber-950/30 text-amber-200'
          : 'border-emerald-500/30 bg-emerald-950/20 text-emerald-200'
      }`}
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {error || isDegraded ? (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          ) : (
            <DatabaseZap className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
          )}
          <span>
            {error ? (
              <>
                <strong className="font-semibold text-amber-300">FastAPI Bridge Disconnected:</strong> {error}{' '}
                <span className="text-amber-100/80">
                  (Start server with <code className="font-mono">python -m api_bridge.server</code> • auto-retrying
                  every 5s)
                </span>
              </>
            ) : isDegraded && bridgeHealth ? (
              <>
                <strong className="font-semibold text-amber-300">FastAPI Bridge Degraded:</strong> Python CLI{' '}
                {bridgeHealth.pythonEngine.available ? 'ready' : 'missing'}, C++ CLI{' '}
                {bridgeHealth.cppEngine.available ? 'ready' : 'unavailable (SE & RR disabled)'}.
              </>
            ) : isHealthy && bridgeHealth ? (
              <>
                <strong className="font-semibold text-emerald-300">Live Engine Connected (FastAPI Bridge)</strong> —{' '}
                C++ ({bridgeHealth.cppEngine.formats.join(', ')}) + Python CLI (
                {bridgeHealth.pythonEngine.formats.join(', ')}, {bridgeHealth.sportsCount} Sports)
                {bridgeHealth.storage
                  ? ` • JSON Store: ${bridgeHealth.storage.tournamentCount} event(s)`
                  : ''}
                {storageWarning ? ` • Storage Notice: ${storageWarning}` : ''}
              </>
            ) : (
              <>
                <strong className="font-semibold text-emerald-300">Connecting to FastAPI Bridge...</strong>
              </>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={checkingHealth}
            onClick={() => void refreshTournaments()}
            className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-slate-200 transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF] disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>Retry</span>
          </button>
          <button
            type="button"
            onClick={() => setAdapterMode('mock-preview')}
            className="rounded border border-amber-500/40 bg-slate-900/80 px-2 py-0.5 text-[11px] font-medium text-slate-100 transition hover:border-[#00D4FF]/60 hover:text-[#00D4FF]"
          >
            Switch to Mock Preview
          </button>
        </div>
      </div>
    </div>
  );
}
