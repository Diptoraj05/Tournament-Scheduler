import type { TournamentFormat, TournamentStatus } from '../../types/enums';
import type { EngineOrigin } from '../../types/capabilities';

const STATUS_STYLES: Record<TournamentStatus, string> = {
  DRAFT: 'border-slate-700 bg-slate-800/70 text-slate-300',
  REGISTRATION_OPEN: 'border-cyan-500/40 bg-cyan-500/10 text-[#00D4FF]',
  REGISTRATION_CLOSED: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
  ONGOING: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
  COMPLETED: 'border-blue-500/40 bg-blue-500/10 text-blue-300',
  CANCELLED: 'border-rose-500/40 bg-rose-500/10 text-rose-300',
};

const FORMAT_LABELS: Record<TournamentFormat, string> = {
  SINGLE_ELIMINATION: 'Single Elimination',
  ROUND_ROBIN: 'Round Robin',
  GROUP_KNOCKOUT: 'Group + Knockout',
  DOUBLE_ELIMINATION: 'Double Elimination',
  SWISS: 'Swiss System',
};

export function TournamentStatusBadge({ status }: { status: TournamentStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium tracking-wide ${STATUS_STYLES[status]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          status === 'ONGOING'
            ? 'bg-emerald-400 animate-pulse'
            : status === 'REGISTRATION_OPEN'
              ? 'bg-[#00D4FF]'
              : 'bg-current opacity-75'
        }`}
      />
      {status.replace(/_/g, ' ')}
    </span>
  );
}

export function FormatBadge({ format }: { format: TournamentFormat }) {
  return (
    <span className="inline-flex items-center rounded-md border border-[#1E293B] bg-[#0B1220] px-2 py-0.5 text-xs font-medium text-slate-200">
      {FORMAT_LABELS[format]}
    </span>
  );
}

export function EngineOriginBadge({ origin }: { origin: EngineOrigin }) {
  const config: Record<EngineOrigin, { label: string; cls: string }> = {
    'cpp-native': {
      label: 'C++ Native',
      cls: 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300',
    },
    'python-cli': {
      label: 'Python CLI',
      cls: 'border-cyan-500/35 bg-cyan-500/10 text-[#00D4FF]',
    },
    'both-cpp-and-python': {
      label: 'C++ & Python',
      cls: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    },
  };

  const { label, cls } = config[origin];
  return (
    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-mono ${cls}`}>
      {label}
    </span>
  );
}
