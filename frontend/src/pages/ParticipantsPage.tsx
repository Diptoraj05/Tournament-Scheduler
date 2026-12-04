import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Edit3,
  Plus,
  Search,
  Trash2,
  Upload,
  User,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { ImportParticipantsModal } from '../components/participants/ImportParticipantsModal';
import { ParticipantFormModal } from '../components/participants/ParticipantFormModal';
import { useTournaments } from '../state/TournamentContext';
import type { ParticipantType } from '../types/enums';
import type { Participant } from '../types/tournament';
import { getUiTeamRankingMap } from '../utils/seeding';

export function ParticipantsPage() {
  const { selectedTournament, updateTournament, adapterMode } = useTournaments();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | ParticipantType>('ALL');
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [editingParticipant, setEditingParticipant] = useState<Participant | null>(null);
  const [importOpen, setImportOpen] = useState<boolean>(false);
  const [deleteTarget, setDeleteTarget] = useState<Participant | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const uiTeamRankings = useMemo(
    () => getUiTeamRankingMap(selectedTournament?.rules.customRules),
    [selectedTournament],
  );

  const participants = selectedTournament?.participants ?? [];

  const filteredParticipants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return participants.filter((p) => {
      if (typeFilter !== 'ALL' && p.type !== typeFilter) return false;
      if (!q) return true;
      if (p.name.toLowerCase().includes(q) || String(p.id).includes(q)) return true;
      if (p.type === 'TEAM' && p.memberIds.some((mid) => String(mid).includes(q))) return true;
      return false;
    });
  }, [participants, searchQuery, typeFilter]);

  const playerCount = participants.filter((p) => p.type === 'PLAYER').length;
  const teamCount = participants.filter((p) => p.type === 'TEAM').length;
  const existingIds = useMemo(() => new Set(participants.map((p) => p.id)), [participants]);

  if (!selectedTournament) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
        <Users className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Create a tournament or switch to Mock Preview mode on the Dashboard to manage participants.
        </p>
        <Link
          to="/tournaments/new"
          className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950"
        >
          <Plus className="h-4 w-4" />
          <span>Create Tournament</span>
        </Link>
      </div>
    );
  }

  const persistParticipants = async (
    nextParticipants: Participant[],
    nextTeamRankings?: Record<number, number>,
  ) => {
    setActionError(null);
    const updatedCustomRules = { ...(selectedTournament.rules.customRules ?? {}) };
    if (nextTeamRankings !== undefined) {
      updatedCustomRules.teamRankings = nextTeamRankings;
    }

    const res = await updateTournament({
      ...selectedTournament,
      participants: nextParticipants,
      rules: {
        ...selectedTournament.rules,
        customRules: updatedCustomRules,
      },
    });
    if (!res.success) {
      setActionError(res.error);
    }
  };

  const handleSaveParticipant = async (saved: Participant, uiTeamRank?: number) => {
    const exists = participants.some((p) => p.id === saved.id);
    const nextParticipants = exists
      ? participants.map((p) => (p.id === saved.id ? saved : p))
      : [...participants, saved];

    const nextTeamRankings = { ...uiTeamRankings };
    if (saved.type === 'TEAM') {
      if (uiTeamRank !== undefined) {
        nextTeamRankings[saved.id] = uiTeamRank;
      } else {
        delete nextTeamRankings[saved.id];
      }
    }

    await persistParticipants(nextParticipants, nextTeamRankings);
    setFormOpen(false);
    setEditingParticipant(null);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const nextParticipants = participants.filter((p) => p.id !== deleteTarget.id);
    const nextTeamRankings = { ...uiTeamRankings };
    delete nextTeamRankings[deleteTarget.id];
    await persistParticipants(nextParticipants, nextTeamRankings);
    setDeleteTarget(null);
  };

  const handleImport = async (imported: Participant[]) => {
    await persistParticipants([...participants, ...imported]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 lg:flex-row lg:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs text-[#00D4FF]">#{selectedTournament.tournamentId}</span>
            <h2 className="text-lg font-bold text-white sm:text-xl">{selectedTournament.name}</h2>
            <TournamentStatusBadge status={selectedTournament.status} />
            <FormatBadge format={selectedTournament.rules.format} />
          </div>
          <p className="mt-1 text-xs text-slate-400">
            Manage <code className="font-mono text-slate-300">PLAYER</code> and{' '}
            <code className="font-mono text-slate-300">TEAM</code> entrants for {selectedTournament.sport} ({selectedTournament.category}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import CSV/JSON</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingParticipant(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.22)] transition hover:brightness-110"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Participant</span>
          </button>
          <Link
            to="/seeding"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3.5 py-2 text-xs font-semibold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
          >
            <span>Seeding &amp; BYEs</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {actionError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{actionError}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="text-xs text-slate-400">Total Entrants</div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-white">{participants.length}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            {participants.length < 2
              ? 'Minimum 2 entrants required for fixture generation'
              : 'Minimum participant count satisfied'}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Players</span>
            <User className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-white">{playerCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">Ranked via numeric ranking</div>
        </div>
        <div className="rounded-xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>Teams</span>
            <Users className="h-4 w-4 text-[#00D4FF]" />
          </div>
          <div className="mt-1 tabular-nums text-2xl font-bold text-white">{teamCount}</div>
          <div className="mt-1 text-[11px] text-amber-300/90">
            Backend <code className="font-mono">Team.rankingValue = 0</code>
          </div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Search participants"
              placeholder="Search by name, ID, or team member ID..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-xl border border-[#1E293B] bg-[#080D18] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2">
            {(['ALL', 'PLAYER', 'TEAM'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                  typeFilter === t
                    ? 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                }`}
              >
                {t === 'ALL' ? `All (${participants.length})` : t === 'PLAYER' ? `Players (${playerCount})` : `Teams (${teamCount})`}
              </button>
            ))}
          </div>
        </div>

        {/* Empty States */}
        {participants.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#1E293B] bg-[#080D18]/60 p-10 text-center">
            <Users className="mx-auto h-9 w-9 text-slate-500" />
            <h3 className="mt-3 text-sm font-semibold text-white">No Participants Registered Yet</h3>
            <p className="mt-1 text-xs text-slate-400">
              Add individual players or teams, or import a CSV/JSON roster to prepare seeding.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingParticipant(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#00D4FF] px-4 py-2 text-xs font-semibold text-slate-950"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add First Entrant</span>
              </button>
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#0D1424] px-4 py-2 text-xs font-medium text-slate-200"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV/JSON</span>
              </button>
            </div>
          </div>
        ) : filteredParticipants.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-[#1E293B] p-8 text-center text-xs text-slate-400">
            No entrants match &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="mt-4 hidden overflow-x-auto md:block">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#1E293B] text-[11px] uppercase tracking-wider text-slate-400">
                    <th className="py-2.5 pr-4">ID</th>
                    <th className="py-2.5 pr-4">Type</th>
                    <th className="py-2.5 pr-4">Name</th>
                    <th className="py-2.5 pr-4">Ranking / Seed Value</th>
                    <th className="py-2.5 pr-4">Details</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B]/70">
                  {filteredParticipants.map((p) => (
                    <tr key={p.id} className="hover:bg-[#0B1324]/80">
                      <td className="py-3 pr-4 font-mono tabular-nums text-[#00D4FF]">#{p.id}</td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-mono ${
                            p.type === 'PLAYER'
                              ? 'border-cyan-500/35 bg-cyan-500/10 text-[#00D4FF]'
                              : 'border-indigo-500/35 bg-indigo-500/10 text-indigo-300'
                          }`}
                        >
                          {p.type === 'PLAYER' ? <User className="h-3 w-3" /> : <Users className="h-3 w-3" />}
                          {p.type}
                        </span>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-white">{p.name}</td>
                      <td className="py-3 pr-4 tabular-nums">
                        {p.type === 'PLAYER' ? (
                          <span className="font-mono text-slate-200">Rank #{p.ranking}</span>
                        ) : (
                          <div className="space-y-0.5">
                            <span className="font-mono text-amber-300">
                              Backend: 0 (fixed)
                            </span>
                            {uiTeamRankings[p.id] !== undefined && (
                              <div className="text-[10px] text-slate-400">
                                UI ref rank: #{uiTeamRankings[p.id]}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-300">
                        {p.type === 'PLAYER' ? (
                          <span className="font-mono tabular-nums">Rating: {p.rating}</span>
                        ) : (
                          <span className="font-mono text-[11px]">
                            Members ({p.memberIds.length}):{' '}
                            {p.memberIds.length > 0 ? p.memberIds.join(', ') : 'None'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingParticipant(p);
                              setFormOpen(true);
                            }}
                            aria-label={`Edit ${p.name}`}
                            className="rounded-lg border border-[#1E293B] bg-[#080D18] p-1.5 text-slate-300 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
                            aria-label={`Delete ${p.name}`}
                            className="rounded-lg border border-[#1E293B] bg-[#080D18] p-1.5 text-slate-300 transition hover:border-rose-500/50 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="mt-4 space-y-2.5 md:hidden">
              {filteredParticipants.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#00D4FF]">#{p.id}</span>
                        <span className="font-semibold text-white">{p.name}</span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        {p.type === 'PLAYER'
                          ? `PLAYER • Rank #${p.ranking} • Rating ${p.rating}`
                          : `TEAM • Members: ${p.memberIds.join(', ') || 'None'} • Backend rank: 0`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingParticipant(p);
                          setFormOpen(true);
                        }}
                        aria-label={`Edit ${p.name}`}
                        className="rounded-lg border border-[#1E293B] p-1.5 text-slate-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(p)}
                        aria-label={`Delete ${p.name}`}
                        className="rounded-lg border border-[#1E293B] p-1.5 text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="mt-4 border-t border-[#1E293B] pt-3 text-[11px] text-slate-400">
          State mode:{' '}
          <strong className="text-slate-200">
            {adapterMode === 'mock-preview' ? 'Mock Preview (in-memory context)' : 'FastAPI Bridge'}
          </strong>
          . Changes persist across page navigation within this session.
        </div>
      </div>

      {/* Modals */}
      <ParticipantFormModal
        open={formOpen}
        editingParticipant={editingParticipant}
        existingParticipants={participants}
        existingTeamRank={editingParticipant ? uiTeamRankings[editingParticipant.id] : undefined}
        onSave={(saved, uiRank) => void handleSaveParticipant(saved, uiRank)}
        onClose={() => {
          setFormOpen(false);
          setEditingParticipant(null);
        }}
      />

      <ImportParticipantsModal
        open={importOpen}
        existingIds={existingIds}
        onImport={(imported) => void handleImport(imported)}
        onClose={() => setImportOpen(false)}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Remove Participant?"
        message={
          deleteTarget
            ? `Remove #${deleteTarget.id} "${deleteTarget.name}" from "${selectedTournament.name}"? This updates the active tournament roster immediately.`
            : ''
        }
        confirmLabel="Delete"
        onConfirm={() => void handleDeleteConfirm()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
