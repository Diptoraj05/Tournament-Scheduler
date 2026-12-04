import { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Code2,
  Info,
  Plus,
  RotateCcw,
  Save,
  Settings,
  Trash2,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ConfirmDialog } from '../components/common/ConfirmDialog';
import { FormatBadge, TournamentStatusBadge } from '../components/common/StatusBadge';
import { useTournaments } from '../state/TournamentContext';
import {
  BYE_POLICY_CAPABILITIES,
  FORMAT_CAPABILITIES,
  SEEDING_CAPABILITIES,
  SPORT_CAPABILITIES,
  TIE_BREAK_LABELS,
} from '../types/capabilities';
import type {
  ByePolicy,
  MatchFormat,
  SeedingMethod,
  TieBreakMethod,
  TournamentFormat,
  TournamentStatus,
} from '../types/enums';
import type { Tournament, TournamentRules } from '../types/tournament';
import { sportAllowsDrawsByNature } from '../utils/sportScoring';

const ALL_STATUSES: TournamentStatus[] = [
  'DRAFT',
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'ONGOING',
  'COMPLETED',
  'CANCELLED',
];

export function TournamentSettingsPage() {
  const navigate = useNavigate();
  const { selectedTournament, updateTournament, deleteTournament, adapterMode } = useTournaments();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sport, setSport] = useState('Badminton');
  const [category, setCategory] = useState('');
  const [startDate, setStartDate] = useState('');
  const [status, setStatus] = useState<TournamentStatus>('DRAFT');
  const [rules, setRules] = useState<TournamentRules | null>(null);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);
  const [confirmFormatResetOpen, setConfirmFormatResetOpen] = useState(false);

  const syncFromSelected = (t: Tournament) => {
    setName(t.name);
    setDescription(typeof t.rules.customRules?.description === 'string' ? t.rules.customRules.description : '');
    setSport(t.sport);
    setCategory(t.category);
    setStartDate(typeof t.rules.customRules?.startDate === 'string' ? t.rules.customRules.startDate : '');
    setStatus(t.status);
    setRules(structuredClone(t.rules));
    setErrors({});
    setSaveError(null);
  };

  useEffect(() => {
    if (selectedTournament) {
      syncFromSelected(selectedTournament);
      setSaveMessage(null);
    }
  }, [selectedTournament]);

  if (!selectedTournament || !rules) {
    return (
      <div className="rounded-2xl border border-dashed border-[#1E293B] bg-[#0D1424] p-10 text-center">
        <Settings className="mx-auto h-10 w-10 text-slate-500" />
        <h2 className="mt-3 text-base font-bold text-white">No Tournament Selected</h2>
        <p className="mt-1 text-xs text-slate-400">
          Create or select a tournament first to inspect or edit its settings.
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

  const hasExistingFixtures =
    selectedTournament.rounds.length > 0 || selectedTournament.groups.length > 0;
  const formatChanged = rules.format !== selectedTournament.rules.format;
  const sportDraws = sportAllowsDrawsByNature(sport);
  const formatSupportsDraws =
    rules.format === 'ROUND_ROBIN' || rules.format === 'SWISS' || rules.format === 'GROUP_KNOCKOUT';

  const updateRule = <K extends keyof TournamentRules>(key: K, value: TournamentRules[K]) => {
    setRules((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaveMessage(null);
  };

  const validate = (): Record<string, string> => {
    const next: Record<string, string> = {};
    if (name.trim().length < 3) next.name = 'Tournament name must be at least 3 characters.';
    if (!category.trim()) next.category = 'Category is required.';
    if (rules.matchDurationMinutes <= 0) next.matchDurationMinutes = 'Duration must be > 0.';
    if (rules.restMinutes < 0) next.restMinutes = 'Rest minutes cannot be negative.';
    if (rules.pointsPerGame < 1) next.pointsPerGame = 'Points per game must be >= 1.';
    if (rules.winBy < 1) next.winBy = 'Win-by margin must be >= 1.';
    if (rules.maximumPoints < rules.pointsPerGame) {
      next.maximumPoints = 'Maximum points must be >= points per game.';
    }
    if (rules.pointsForWin <= 0) next.pointsForWin = 'Win points must be > 0.';
    if (rules.pointsForDraw < 0 || rules.pointsForLoss < 0) {
      next.pointsForDraw = 'Draw/loss points cannot be negative.';
    }
    if (rules.format === 'GROUP_KNOCKOUT') {
      if (rules.numberOfGroups < 1) next.numberOfGroups = 'Must have >= 1 group.';
      if (rules.qualifiersPerGroup < 1) next.qualifiersPerGroup = 'Must have >= 1 qualifier.';
      else if (rules.numberOfGroups * rules.qualifiersPerGroup < 2) {
        next.qualifiersPerGroup = 'Total qualifiers (groups × qualifiers) must be >= 2.';
      }
    }
    if (rules.format === 'SWISS' && rules.swissRounds < 0) {
      next.swissRounds = 'Swiss rounds cannot be negative.';
    }
    return next;
  };

  const buildUpdatedTournament = (clearFixtures: boolean): Tournament => {
    const nextCustomRules: Record<string, unknown> = {
      ...(rules.customRules ?? {}),
    };
    if (description.trim()) nextCustomRules.description = description.trim();
    else delete nextCustomRules.description;
    if (startDate) nextCustomRules.startDate = startDate;
    else delete nextCustomRules.startDate;

    return {
      ...selectedTournament,
      name: name.trim(),
      sport,
      category: category.trim(),
      status,
      rules: {
        ...rules,
        customRules: nextCustomRules,
      },
      rounds: clearFixtures ? [] : selectedTournament.rounds,
      groups: clearFixtures ? [] : selectedTournament.groups,
      standings: clearFixtures ? [] : selectedTournament.standings,
    };
  };

  const performSave = async (clearFixtures: boolean) => {
    setSaveError(null);
    setSaveMessage(null);
    const updated = buildUpdatedTournament(clearFixtures);
    const res = await updateTournament(updated);
    if (res.success) {
      setSaveMessage(
        clearFixtures
          ? 'Settings saved and existing fixtures cleared for the new format.'
          : 'Tournament settings saved and synchronized with Dashboard & Standings.',
      );
    } else {
      setSaveError(res.error);
    }
  };

  const handleSaveClick = (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});

    if (formatChanged && hasExistingFixtures) {
      setConfirmFormatResetOpen(true);
      return;
    }
    void performSave(false);
  };

  const selectedSeedingCap = SEEDING_CAPABILITIES.find((s) => s.method === rules.seedingMethod);
  const selectedByeCap = BYE_POLICY_CAPABILITIES.find((b) => b.policy === rules.byePolicy);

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
            Configure tournament metadata, status lifecycle, scoring rules, and tie-breakers (
            {adapterMode === 'mock-preview' ? 'Mock Preview in-memory persistence' : 'FastAPI Bridge'}).
          </p>
        </div>

        <button
          type="button"
          onClick={() => syncFromSelected(selectedTournament)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-600 hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset Unsaved</span>
        </button>
      </div>

      {saveMessage && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-200">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span>{saveMessage}</span>
          </span>
        </div>
      )}

      {saveError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3.5 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{saveError}</span>
        </div>
      )}

      <form onSubmit={handleSaveClick} className="space-y-6">
        {/* Basic Details & Status */}
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">General Details &amp; Status</h3>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="settings-name" className="block text-xs font-medium text-slate-300">
                Tournament Name
              </label>
              <input
                id="settings-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.name && <p className="mt-1 text-[11px] text-rose-400">{errors.name}</p>}
            </div>

            <div>
              <label htmlFor="settings-sport" className="block text-xs font-medium text-slate-300">
                Sport
              </label>
              <select
                id="settings-sport"
                value={sport}
                onChange={(e) => setSport(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {SPORT_CAPABILITIES.map((s) => (
                  <option key={s.sportName} value={s.sportName}>
                    {s.sportName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-category" className="block text-xs font-medium text-slate-300">
                Category / Division
              </label>
              <input
                id="settings-category"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.category && <p className="mt-1 text-[11px] text-rose-400">{errors.category}</p>}
            </div>

            <div>
              <label htmlFor="settings-status" className="block text-xs font-medium text-slate-300">
                Tournament Status
              </label>
              <select
                id="settings-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as TournamentStatus)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-date" className="block text-xs font-medium text-slate-300">
                Target Date <span className="font-mono text-[10px] text-slate-500">(customRules.startDate)</span>
              </label>
              <input
                id="settings-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label htmlFor="settings-description" className="block text-xs font-medium text-slate-300">
                Description <span className="font-mono text-[10px] text-slate-500">(customRules.description)</span>
              </label>
              <textarea
                id="settings-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Format, Match & Scoring Rules */}
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Format, Match &amp; Scoring Rules</h3>
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Info className="h-3.5 w-3.5 text-[#00D4FF]" />
              <span>Python sport validators enforce sport defaults (e.g. Badminton 21/30/Bo3)</span>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="settings-format" className="block text-xs font-medium text-slate-300">
                Tournament Format
              </label>
              <select
                id="settings-format"
                value={rules.format}
                onChange={(e) => updateRule('format', e.target.value as TournamentFormat)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {FORMAT_CAPABILITIES.map((f) => (
                  <option key={f.format} value={f.format}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="settings-match-format" className="block text-xs font-medium text-slate-300">
                Match Format
              </label>
              <select
                id="settings-match-format"
                value={rules.matchFormat}
                onChange={(e) => updateRule('matchFormat', e.target.value as MatchFormat)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                <option value="BEST_OF_1">BEST_OF_1</option>
                <option value="BEST_OF_3">BEST_OF_3</option>
                <option value="BEST_OF_5">BEST_OF_5</option>
              </select>
            </div>

            <div>
              <label htmlFor="settings-duration" className="block text-xs font-medium text-slate-300">
                Match Duration (min)
              </label>
              <input
                id="settings-duration"
                type="number"
                min={1}
                value={rules.matchDurationMinutes}
                onChange={(e) => updateRule('matchDurationMinutes', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.matchDurationMinutes && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.matchDurationMinutes}</p>
              )}
            </div>

            <div>
              <label htmlFor="settings-rest" className="block text-xs font-medium text-slate-300">
                Rest Minutes
              </label>
              <input
                id="settings-rest"
                type="number"
                min={0}
                value={rules.restMinutes}
                onChange={(e) => updateRule('restMinutes', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.restMinutes && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.restMinutes}</p>
              )}
            </div>

            <div>
              <label htmlFor="settings-ppg" className="block text-xs font-medium text-slate-300">
                Points Per Game
              </label>
              <input
                id="settings-ppg"
                type="number"
                min={1}
                value={rules.pointsPerGame}
                onChange={(e) => updateRule('pointsPerGame', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.pointsPerGame && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.pointsPerGame}</p>
              )}
            </div>

            <div>
              <label htmlFor="settings-winby" className="block text-xs font-medium text-slate-300">
                Win By
              </label>
              <input
                id="settings-winby"
                type="number"
                min={1}
                value={rules.winBy}
                onChange={(e) => updateRule('winBy', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.winBy && <p className="mt-1 text-[11px] text-rose-400">{errors.winBy}</p>}
            </div>

            <div>
              <label htmlFor="settings-maxpts" className="block text-xs font-medium text-slate-300">
                Maximum Points
              </label>
              <input
                id="settings-maxpts"
                type="number"
                min={1}
                value={rules.maximumPoints}
                onChange={(e) => updateRule('maximumPoints', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.maximumPoints && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.maximumPoints}</p>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="settings-pwin" className="block text-[11px] font-medium text-slate-300">
                  Win Pts
                </label>
                <input
                  id="settings-pwin"
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={rules.pointsForWin}
                  onChange={(e) => updateRule('pointsForWin', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-2 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="settings-pdraw" className="block text-[11px] font-medium text-slate-300">
                  Draw Pts
                </label>
                <input
                  id="settings-pdraw"
                  type="number"
                  step="0.5"
                  min={0}
                  disabled={!sportDraws || !formatSupportsDraws}
                  value={rules.pointsForDraw}
                  onChange={(e) => updateRule('pointsForDraw', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-2 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none disabled:opacity-45"
                />
              </div>
              <div>
                <label htmlFor="settings-ploss" className="block text-[11px] font-medium text-slate-300">
                  Loss Pts
                </label>
                <input
                  id="settings-ploss"
                  type="number"
                  step="0.5"
                  min={0}
                  value={rules.pointsForLoss}
                  onChange={(e) => updateRule('pointsForLoss', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-2 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Conditional Format Settings */}
          {rules.format === 'GROUP_KNOCKOUT' && (
            <div className="grid grid-cols-1 gap-4 border-t border-[#1E293B] pt-4 sm:grid-cols-2">
              <div>
                <label htmlFor="settings-groups" className="block text-xs font-medium text-slate-300">
                  Number of Groups
                </label>
                <input
                  id="settings-groups"
                  type="number"
                  min={1}
                  max={26}
                  value={rules.numberOfGroups}
                  onChange={(e) => updateRule('numberOfGroups', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.numberOfGroups && (
                  <p className="mt-1 text-[11px] text-rose-400">{errors.numberOfGroups}</p>
                )}
              </div>
              <div>
                <label htmlFor="settings-qualifiers" className="block text-xs font-medium text-slate-300">
                  Qualifiers Per Group
                </label>
                <input
                  id="settings-qualifiers"
                  type="number"
                  min={1}
                  value={rules.qualifiersPerGroup}
                  onChange={(e) => updateRule('qualifiersPerGroup', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.qualifiersPerGroup && (
                  <p className="mt-1 text-[11px] text-rose-400">{errors.qualifiersPerGroup}</p>
                )}
              </div>
            </div>
          )}

          {rules.format === 'SWISS' && (
            <div className="border-t border-[#1E293B] pt-4 max-w-xs">
              <label htmlFor="settings-swiss-rounds" className="block text-xs font-medium text-slate-300">
                Swiss Rounds (0 = Auto)
              </label>
              <input
                id="settings-swiss-rounds"
                type="number"
                min={0}
                value={rules.swissRounds}
                onChange={(e) => updateRule('swissRounds', Number(e.target.value))}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 font-mono text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.swissRounds && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.swissRounds}</p>
              )}
            </div>
          )}

          {rules.format === 'DOUBLE_ELIMINATION' && (
            <div className="border-t border-[#1E293B] pt-4">
              <label className="inline-flex items-center gap-2.5 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={rules.allowGrandFinalReset}
                  onChange={(e) => updateRule('allowGrandFinalReset', e.target.checked)}
                  className="h-4 w-4 accent-[#00D4FF]"
                />
                <span>Allow Grand Final Reset (when Losers Bracket winner wins Grand Final)</span>
              </label>
            </div>
          )}
        </section>

        {/* Tie-Break, Seeding & BYE Policy */}
        <section className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white">Tie-Break, Seeding &amp; BYE Policy</h3>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div>
              <label htmlFor="settings-tiebreak" className="block text-xs font-medium text-slate-300">
                Tie-Break Method
              </label>
              <select
                id="settings-tiebreak"
                value={rules.tieBreakMethod}
                onChange={(e) => updateRule('tieBreakMethod', e.target.value as TieBreakMethod)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {(Object.keys(TIE_BREAK_LABELS) as TieBreakMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {TIE_BREAK_LABELS[m].label}
                  </option>
                ))}
              </select>
              {TIE_BREAK_LABELS[rules.tieBreakMethod].pythonOnly && rules.format !== 'SWISS' && (
                <p className="mt-1.5 flex items-start gap-1 text-[11px] text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{rules.tieBreakMethod} is supported in Python Swiss only.</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="settings-seeding" className="block text-xs font-medium text-slate-300">
                Seeding Method
              </label>
              <select
                id="settings-seeding"
                value={rules.seedingMethod}
                onChange={(e) => updateRule('seedingMethod', e.target.value as SeedingMethod)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {SEEDING_CAPABILITIES.map((s) => (
                  <option key={s.method} value={s.method}>
                    {s.label} {s.backendImplemented ? '(Backend Supported)' : '(Preview / Enum Only)'}
                  </option>
                ))}
              </select>
              {selectedSeedingCap && !selectedSeedingCap.backendImplemented && (
                <p className="mt-1.5 flex items-start gap-1 text-[11px] text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{selectedSeedingCap.note}</span>
                </p>
              )}
            </div>

            <div>
              <label htmlFor="settings-bye" className="block text-xs font-medium text-slate-300">
                BYE Policy
              </label>
              <select
                id="settings-bye"
                value={rules.byePolicy}
                onChange={(e) => updateRule('byePolicy', e.target.value as ByePolicy)}
                className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
              >
                {BYE_POLICY_CAPABILITIES.map((b) => (
                  <option key={b.policy} value={b.policy}>
                    {b.label} {b.backendImplemented ? '(Backend Supported)' : '(Enum Only)'}
                  </option>
                ))}
              </select>
              {selectedByeCap && !selectedByeCap.backendImplemented && (
                <p className="mt-1.5 flex items-start gap-1 text-[11px] text-amber-300">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{selectedByeCap.note}</span>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#1E293B] bg-[#0D1424] p-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowJson((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2 text-xs font-medium text-slate-300 hover:border-[#00D4FF]/50 hover:text-white"
            >
              <Code2 className="h-4 w-4 text-[#00D4FF]" />
              <span>{showJson ? 'Hide Tournament JSON' : 'Inspect Tournament JSON'}</span>
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-950/20 px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20"
            >
              <Trash2 className="h-4 w-4" />
              <span>Delete Tournament</span>
            </button>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.25)] transition hover:brightness-110"
          >
            <Save className="h-4 w-4" />
            <span>Save Settings</span>
          </button>
        </div>
      </form>

      {showJson && (
        <div className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-4">
          <pre className="max-h-80 overflow-auto font-mono text-[11px] text-slate-300">
            {JSON.stringify(buildUpdatedTournament(false), null, 2)}
          </pre>
        </div>
      )}

      <ConfirmDialog
        open={confirmFormatResetOpen}
        title="Change Tournament Format & Clear Fixtures?"
        message={`Changing the tournament format from ${selectedTournament.rules.format} to ${rules.format} requires clearing existing rounds, groups, and standings so bracket data stays consistent.`}
        confirmLabel="Save & Clear Fixtures"
        onConfirm={() => {
          setConfirmFormatResetOpen(false);
          void performSave(true);
        }}
        onCancel={() => setConfirmFormatResetOpen(false)}
      />

      <ConfirmDialog
        open={confirmDeleteOpen}
        title="Delete Tournament?"
        message={`Permanently remove "${selectedTournament.name}" (#${selectedTournament.tournamentId}) and its associated fixtures, standings, and scheduling workspace from ${
          adapterMode === 'mock-preview' ? 'Mock Preview memory' : 'persistent JSON storage'
        }?`}
        confirmLabel="Delete Permanently"
        onConfirm={async () => {
          setConfirmDeleteOpen(false);
          const res = await deleteTournament(selectedTournament.tournamentId);
          if (res.success) {
            navigate('/');
          } else {
            setSaveError(res.error);
          }
        }}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
