import { useEffect, useState } from 'react';
import { AlertCircle, Plus, Shield, User, Users, X } from 'lucide-react';
import type { ParticipantType } from '../../types/enums';
import type {
  Participant,
  PlayerParticipant,
  TeamParticipant,
} from '../../types/tournament';

interface ParticipantFormModalProps {
  open: boolean;
  editingParticipant: Participant | null;
  existingParticipants: Participant[];
  existingTeamRank?: number;
  onSave: (participant: Participant, uiTeamRank?: number) => void;
  onClose: () => void;
}

export function ParticipantFormModal({
  open,
  editingParticipant,
  existingParticipants,
  existingTeamRank,
  onSave,
  onClose,
}: ParticipantFormModalProps) {
  const isEditing = editingParticipant !== null;

  const [type, setType] = useState<ParticipantType>('PLAYER');
  const [idInput, setIdInput] = useState<string>('1');
  const [name, setName] = useState<string>('');
  const [rankingInput, setRankingInput] = useState<string>('1');
  const [ratingInput, setRatingInput] = useState<string>('1000');
  const [memberIds, setMemberIds] = useState<number[]>([]);
  const [newMemberIdInput, setNewMemberIdInput] = useState<string>('');
  const [uiTeamRankInput, setUiTeamRankInput] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const availablePlayers = existingParticipants.filter(
    (p): p is PlayerParticipant => p.type === 'PLAYER' && p.id !== editingParticipant?.id,
  );

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingParticipant) {
      setType(editingParticipant.type);
      setIdInput(String(editingParticipant.id));
      setName(editingParticipant.name);
      if (editingParticipant.type === 'PLAYER') {
        setRankingInput(String(editingParticipant.ranking));
        setRatingInput(String(editingParticipant.rating));
        setMemberIds([]);
        setUiTeamRankInput('');
      } else {
        setMemberIds([...editingParticipant.memberIds]);
        setUiTeamRankInput(existingTeamRank !== undefined ? String(existingTeamRank) : '');
      }
    } else {
      const nextId =
        existingParticipants.reduce((max, p) => Math.max(max, p.id), 0) + 1;
      const nextRanking =
        existingParticipants.filter((p) => p.type === 'PLAYER').length + 1;
      setType('PLAYER');
      setIdInput(String(nextId));
      setName('');
      setRankingInput(String(nextRanking));
      setRatingInput('1000');
      setMemberIds([]);
      setNewMemberIdInput('');
      setUiTeamRankInput('');
    }
  }, [open, editingParticipant, existingParticipants, existingTeamRank]);

  if (!open) return null;

  const toggleMemberId = (pid: number) => {
    setMemberIds((prev) =>
      prev.includes(pid) ? prev.filter((id) => id !== pid) : [...prev, pid],
    );
  };

  const handleAddCustomMemberId = () => {
    const parsed = Number(newMemberIdInput.trim());
    if (!Number.isInteger(parsed) || parsed <= 0) {
      setError('Member ID must be a positive integer.');
      return;
    }
    if (memberIds.includes(parsed)) {
      setError(`Member ID #${parsed} is already in this team.`);
      return;
    }
    setError(null);
    setMemberIds((prev) => [...prev, parsed]);
    setNewMemberIdInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedId = Number(idInput.trim());
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      setError('Participant ID must be a positive integer.');
      return;
    }

    const duplicate = existingParticipants.some(
      (p) => p.id === parsedId && p.id !== editingParticipant?.id,
    );
    if (duplicate) {
      setError(`Participant ID #${parsedId} already exists in this tournament.`);
      return;
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Name is required.');
      return;
    }

    if (type === 'PLAYER') {
      const ranking = Number(rankingInput);
      const rating = Number(ratingInput);
      if (!Number.isInteger(ranking) || ranking < 0) {
        setError('Player ranking must be a non-negative integer (lower = higher seed).');
        return;
      }
      if (!Number.isFinite(rating) || rating < 0) {
        setError('Player rating must be a non-negative number.');
        return;
      }

      const player: PlayerParticipant = {
        id: parsedId,
        name: trimmedName,
        type: 'PLAYER',
        ranking,
        rating,
        rankingValue: ranking,
      };
      onSave(player);
      return;
    }

    let uiTeamRank: number | undefined;
    if (uiTeamRankInput.trim() !== '') {
      const parsedRank = Number(uiTeamRankInput.trim());
      if (!Number.isInteger(parsedRank) || parsedRank < 0) {
        setError('Optional UI team ranking must be a non-negative integer.');
        return;
      }
      uiTeamRank = parsedRank;
    }

    const team: TeamParticipant = {
      id: parsedId,
      name: trimmedName,
      type: 'TEAM',
      memberIds: [...memberIds],
      // Strictly aligned with C++ Team.h and Python participant.py (always returns 0)
      rankingValue: 0,
    };
    onSave(team, uiTeamRank);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="participant-modal-title"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#1E293B] bg-[#0D1424] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1E293B] pb-3">
          <h3 id="participant-modal-title" className="text-base font-bold text-white">
            {isEditing ? `Edit ${editingParticipant.type === 'PLAYER' ? 'Player' : 'Team'}` : 'Add Participant or Team'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {/* Type switcher */}
          <div>
            <span className="block text-xs font-medium text-slate-300">Participant Type</span>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={isEditing}
                onClick={() => setType('PLAYER')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition ${
                  type === 'PLAYER'
                    ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                } ${isEditing ? 'cursor-not-allowed opacity-70' : ''}`}
              >
                <User className="h-3.5 w-3.5" />
                <span>PLAYER</span>
              </button>
              <button
                type="button"
                disabled={isEditing}
                onClick={() => setType('TEAM')}
                className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-semibold transition ${
                  type === 'TEAM'
                    ? 'border-[#00D4FF] bg-[#00D4FF]/15 text-[#00D4FF]'
                    : 'border-[#1E293B] bg-[#080D18] text-slate-400 hover:text-white'
                } ${isEditing ? 'cursor-not-allowed opacity-70' : ''}`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>TEAM</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="participant-id-input" className="block text-xs font-medium text-slate-300">
                {type === 'TEAM' ? 'Team ID' : 'Participant ID'} <span className="text-rose-400">*</span>
              </label>
              <input
                id="participant-id-input"
                type="number"
                min={1}
                disabled={isEditing}
                value={idInput}
                onChange={(e) => setIdInput(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none disabled:opacity-60"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="participant-name-input" className="block text-xs font-medium text-slate-300">
                {type === 'TEAM' ? 'Team Name' : 'Player Name'} <span className="text-rose-400">*</span>
              </label>
              <input
                id="participant-name-input"
                type="text"
                placeholder={type === 'TEAM' ? 'e.g., Apex Strikers' : 'e.g., Rahul Sharma'}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
          </div>

          {type === 'PLAYER' ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="player-ranking-input" className="block text-xs font-medium text-slate-300">
                  Ranking (1 = top seed)
                </label>
                <input
                  id="player-ranking-input"
                  type="number"
                  min={0}
                  value={rankingInput}
                  onChange={(e) => setRankingInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                <p className="mt-1 text-[10px] text-slate-400">
                  Used as <code className="font-mono">getRankingValue()</code> by backend seeding.
                </p>
              </div>

              <div>
                <label htmlFor="player-rating-input" className="block text-xs font-medium text-slate-300">
                  Rating (ELO / Points)
                </label>
                <input
                  id="player-rating-input"
                  type="number"
                  min={0}
                  step="any"
                  value={ratingInput}
                  onChange={(e) => setRatingInput(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Member selection & management */}
              <div className="rounded-xl border border-[#1E293B] bg-[#080D18] p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-200">
                    Team Member IDs ({memberIds.length})
                  </span>
                </div>

                {memberIds.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {memberIds.map((mid) => {
                      const playerMatch = existingParticipants.find((p) => p.id === mid);
                      return (
                        <span
                          key={mid}
                          className="inline-flex items-center gap-1 rounded-md border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-2 py-0.5 text-[11px] font-mono text-[#00D4FF]"
                        >
                          <span>
                            #{mid}
                            {playerMatch ? ` (${playerMatch.name})` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleMemberId(mid)}
                            aria-label={`Remove member ${mid}`}
                            className="hover:text-white"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slate-500">No members assigned yet.</p>
                )}

                {availablePlayers.length > 0 && (
                  <div className="mt-3 border-t border-[#1E293B] pt-2.5">
                    <div className="text-[11px] text-slate-400">Select from registered Players:</div>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {availablePlayers.map((pl) => {
                        const selected = memberIds.includes(pl.id);
                        return (
                          <button
                            key={pl.id}
                            type="button"
                            onClick={() => toggleMemberId(pl.id)}
                            className={`rounded-md border px-2 py-1 text-[11px] transition ${
                              selected
                                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                : 'border-[#1E293B] bg-[#0D1424] text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            #{pl.id} {pl.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="mt-3 flex gap-2">
                  <input
                    type="number"
                    min={1}
                    placeholder="Add member ID (e.g. 101)"
                    value={newMemberIdInput}
                    onChange={(e) => setNewMemberIdInput(e.target.value)}
                    className="flex-1 rounded-lg border border-[#1E293B] bg-[#0D1424] px-2.5 py-1.5 text-xs tabular-nums text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomMemberId}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add ID</span>
                  </button>
                </div>
              </div>

              {/* Team ranking limitation handling */}
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/15 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                  <Shield className="h-3.5 w-3.5 shrink-0" />
                  <span>Backend Team Ranking Limitation</span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-amber-200/90">
                  C++ <code className="font-mono">Team::getRankingValue()</code> and Python{' '}
                  <code className="font-mono">Team.get_ranking_value()</code> always return{' '}
                  <code className="font-mono">0</code>. You can store a UI-only reference rank below
                  (saved in <code className="font-mono">customRules.teamRankings</code>) for display or manual ordering,
                  but the backend engine will treat all teams as <code className="font-mono">rankingValue: 0</code>.
                </p>
                <div className="mt-2.5">
                  <label htmlFor="ui-team-rank" className="block text-[11px] font-medium text-slate-300">
                    UI Reference Team Rank (Optional, Client-Only)
                  </label>
                  <input
                    id="ui-team-rank"
                    type="number"
                    min={0}
                    placeholder="Leave blank (backend uses 0)"
                    value={uiTeamRankInput}
                    onChange={(e) => setUiTeamRankInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-1.5 text-xs tabular-nums text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#1E293B] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110"
            >
              {isEditing ? 'Save Changes' : 'Add Entrant'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
