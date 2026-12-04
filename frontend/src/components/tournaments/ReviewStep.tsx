import { useState } from 'react';
import { AlertCircle, CheckCircle2, Code2, Cpu } from 'lucide-react';
import type { CreateTournamentPayload } from '../../api';
import { FORMAT_CAPABILITIES, SPORT_CAPABILITIES } from '../../types/capabilities';
import { EngineOriginBadge, TournamentStatusBadge } from '../common/StatusBadge';

interface ReviewStepProps {
  payload: CreateTournamentPayload;
  description: string;
  startDate: string;
  adapterMode: 'mock-preview' | 'fastapi-bridge';
  submitError: string | null;
}

export function ReviewStep({
  payload,
  description,
  startDate,
  adapterMode,
  submitError,
}: ReviewStepProps) {
  const [showJson, setShowJson] = useState(false);

  const sportCap = SPORT_CAPABILITIES.find((s) => s.sportName === payload.sport);
  const formatCap = FORMAT_CAPABILITIES.find((f) => f.format === payload.rules.format);

  return (
    <div className="space-y-5">
      {submitError && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-xs text-rose-200">
          <div className="flex items-center gap-2 font-semibold text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>Creation Failed</span>
          </div>
          <p className="mt-1">{submitError}</p>
        </div>
      )}

      <div className="rounded-xl border border-[#00D4FF]/25 bg-[#0A1628] p-4 text-xs text-slate-300">
        <div className="flex items-center gap-2 font-semibold text-[#00D4FF]">
          <Cpu className="h-4 w-4 shrink-0" />
          <span>
            {adapterMode === 'mock-preview'
              ? 'Saving in Mock Preview Mode'
              : 'Submitting to FastAPI HTTP Bridge'}
          </span>
        </div>
        <p className="mt-1 text-slate-300">
          {adapterMode === 'mock-preview'
            ? 'This tournament will be stored in your browser session (TournamentContext & MockPreviewAdapter) and appear immediately on the Dashboard. No database or backend files are modified.'
            : 'This will POST the Tournament payload to the configured FastAPI HTTP bridge endpoint.'}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Basic Info */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <h4 className="text-sm font-semibold text-white">Basic Information</h4>
            <TournamentStatusBadge status={payload.status} />
          </div>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Tournament Name</dt>
              <dd className="font-semibold text-white text-right">{payload.name}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Category</dt>
              <dd className="text-slate-200 text-right">{payload.category}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Target Date</dt>
              <dd className="font-mono text-slate-200 text-right">{startDate}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Description</dt>
              <dd className="mt-1 rounded-lg border border-[#1E293B] bg-[#080D18] p-2.5 text-slate-300">
                {description || 'No description provided.'}
              </dd>
            </div>
          </dl>
        </div>

        {/* Sport & Format */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5">
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
            <h4 className="text-sm font-semibold text-white">Sport &amp; Format Engine</h4>
            {formatCap && <EngineOriginBadge origin={formatCap.authoritativeEngine} />}
          </div>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Sport</dt>
              <dd className="font-semibold text-[#00D4FF]">{payload.sport}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Format</dt>
              <dd className="font-mono text-white">{payload.rules.format}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Match Format</dt>
              <dd className="font-mono text-slate-200">{payload.rules.matchFormat}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-slate-400">Duration / Rest</dt>
              <dd className="tabular-nums text-slate-200">
                {payload.rules.matchDurationMinutes}m / {payload.rules.restMinutes}m
              </dd>
            </div>
            {sportCap && (
              <div className="rounded-lg border border-[#1E293B] bg-[#080D18] p-2.5 font-mono text-[11px] text-slate-300">
                Score Contract: {sportCap.scoreContractSummary}
              </div>
            )}
          </dl>
        </div>

        {/* Format, Seeding & Tie-Break Rules */}
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5 lg:col-span-2">
          <div className="flex items-center gap-2 border-b border-[#1E293B] pb-3">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <h4 className="text-sm font-semibold text-white">Rules &amp; Constraints Summary</h4>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <dt className="text-slate-400">Seeding</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{payload.rules.seedingMethod}</dd>
            </div>
            <div>
              <dt className="text-slate-400">BYE Policy</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{payload.rules.byePolicy}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Tie-Breaker</dt>
              <dd className="mt-0.5 font-mono text-slate-100">{payload.rules.tieBreakMethod}</dd>
            </div>
            <div>
              <dt className="text-slate-400">Win / Draw / Loss</dt>
              <dd className="mt-0.5 tabular-nums font-mono text-slate-100">
                {payload.rules.pointsForWin} / {payload.rules.pointsForDraw} / {payload.rules.pointsForLoss}
              </dd>
            </div>
            {payload.rules.format === 'GROUP_KNOCKOUT' && (
              <div>
                <dt className="text-slate-400">Groups / Qualifiers</dt>
                <dd className="mt-0.5 tabular-nums font-mono text-[#00D4FF]">
                  {payload.rules.numberOfGroups} groups • top {payload.rules.qualifiersPerGroup}
                </dd>
              </div>
            )}
            {payload.rules.format === 'SWISS' && (
              <div>
                <dt className="text-slate-400">Swiss Rounds</dt>
                <dd className="mt-0.5 tabular-nums font-mono text-[#00D4FF]">
                  {payload.rules.swissRounds === 0 ? 'Auto' : payload.rules.swissRounds}
                </dd>
              </div>
            )}
            {payload.rules.format === 'DOUBLE_ELIMINATION' && (
              <div>
                <dt className="text-slate-400">GF Reset</dt>
                <dd className="mt-0.5 font-mono text-[#00D4FF]">
                  {payload.rules.allowGrandFinalReset ? 'Enabled' : 'Disabled'}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </div>

      {/* Collapsible Backend JSON Preview */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-4">
        <button
          type="button"
          onClick={() => setShowJson((v) => !v)}
          className="flex w-full items-center justify-between text-xs font-medium text-slate-300 hover:text-white"
        >
          <span className="inline-flex items-center gap-2">
            <Code2 className="h-4 w-4 text-[#00D4FF]" />
            <span>Inspect Aligned Backend JSON Payload (Tournament Schema)</span>
          </span>
          <span className="font-mono text-[11px] text-[#00D4FF]">
            {showJson ? 'Hide JSON' : 'Show JSON'}
          </span>
        </button>

        {showJson && (
          <pre className="mt-3 max-h-72 overflow-auto rounded-xl border border-[#1E293B] bg-[#070B14] p-3 font-mono text-[11px] text-slate-300">
            {JSON.stringify(payload, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
