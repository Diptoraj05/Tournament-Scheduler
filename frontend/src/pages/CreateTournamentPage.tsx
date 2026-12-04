import { useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Info, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { CreateTournamentPayload } from '../api';
import { FormatSelectorGrid } from '../components/tournaments/FormatSelectorGrid';
import { ReviewStep } from '../components/tournaments/ReviewStep';
import { RulesConfigurationStep } from '../components/tournaments/RulesConfigurationStep';
import { SportSelectorGrid } from '../components/tournaments/SportSelectorGrid';
import { WizardProgress, type WizardStepDef } from '../components/tournaments/WizardProgress';
import { useTournaments } from '../state/TournamentContext';
import type { TournamentFormat, TournamentStatus } from '../types/enums';
import type { SportName } from '../types/sports';
import type { TournamentRules } from '../types/tournament';
import { SPORT_RULE_PROFILES, buildDefaultRulesForSelection } from '../utils/sportDefaults';

const WIZARD_STEPS: WizardStepDef[] = [
  { id: 1, label: 'Basic Info', subtitle: 'Name, category & date' },
  { id: 2, label: 'Sport', subtitle: '7 supported sports' },
  { id: 3, label: 'Format', subtitle: '5 tournament formats' },
  { id: 4, label: 'Rules', subtitle: 'Match, seeding & tie-breaks' },
  { id: 5, label: 'Review', subtitle: 'Verify & create' },
];

interface WizardRouteState {
  preselectedSport?: SportName;
  preselectedFormat?: TournamentFormat;
}

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function CreateTournamentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as WizardRouteState | null) ?? null;

  const { adapterMode, createTournament } = useTournaments();

  const initialSport: SportName = routeState?.preselectedSport ?? 'Badminton';
  const initialFormat: TournamentFormat = routeState?.preselectedFormat ?? 'SINGLE_ELIMINATION';

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [maxVisitedStep, setMaxVisitedStep] = useState<number>(1);

  // Step 1: Basic Info
  const [name, setName] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [category, setCategory] = useState<string>("Men's Singles");
  const [startDate, setStartDate] = useState<string>(getTodayIsoDate());
  const [initialStatus, setInitialStatus] = useState<TournamentStatus>('DRAFT');

  // Step 2 & 3: Sport & Format
  const [sport, setSport] = useState<SportName>(initialSport);
  const [format, setFormat] = useState<TournamentFormat>(initialFormat);

  // Step 4: Rules
  const [rules, setRules] = useState<TournamentRules>(() =>
    buildDefaultRulesForSelection(initialSport, initialFormat),
  );

  // Validation & Submission state
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSelectSport = (nextSport: SportName) => {
    setSport(nextSport);
    const defaults = buildDefaultRulesForSelection(nextSport, format);
    setRules((prev) => ({
      ...defaults,
      seedingMethod: prev.seedingMethod,
      byePolicy: prev.byePolicy,
      numberOfGroups: format === 'GROUP_KNOCKOUT' ? Math.max(2, prev.numberOfGroups) : 0,
      qualifiersPerGroup: format === 'GROUP_KNOCKOUT' ? Math.max(1, prev.qualifiersPerGroup) : 0,
      swissRounds: format === 'SWISS' ? prev.swissRounds : 0,
      allowGrandFinalReset: format === 'DOUBLE_ELIMINATION' ? prev.allowGrandFinalReset : false,
    }));
    const suggested = SPORT_RULE_PROFILES[nextSport].suggestedCategories;
    if (!category.trim() || Object.values(SPORT_RULE_PROFILES).some((p) => p.suggestedCategories.includes(category))) {
      setCategory(suggested[0] ?? 'Open');
    }
    setErrors({});
  };

  const handleSelectFormat = (nextFormat: TournamentFormat) => {
    setFormat(nextFormat);
    const defaults = buildDefaultRulesForSelection(sport, nextFormat);
    setRules((prev) => ({
      ...prev,
      format: nextFormat,
      tieBreakMethod: nextFormat === 'SWISS' ? 'BUCHHOLZ' : prev.tieBreakMethod === 'BUCHHOLZ' || prev.tieBreakMethod === 'SONNEBORN_BERGER' ? defaults.tieBreakMethod : prev.tieBreakMethod,
      numberOfGroups: nextFormat === 'GROUP_KNOCKOUT' ? Math.max(2, prev.numberOfGroups || 2) : 0,
      qualifiersPerGroup: nextFormat === 'GROUP_KNOCKOUT' ? Math.max(1, prev.qualifiersPerGroup || 2) : 0,
      swissRounds: nextFormat === 'SWISS' ? prev.swissRounds : 0,
      allowGrandFinalReset: nextFormat === 'DOUBLE_ELIMINATION' ? true : false,
    }));
    setErrors({});
  };

  const validateStep = (step: number): Record<string, string> => {
    const nextErrors: Record<string, string> = {};

    if (step === 1) {
      if (name.trim().length < 3) {
        nextErrors.name = 'Tournament name must be at least 3 characters.';
      }
      if (!category.trim()) {
        nextErrors.category = 'Category / division is required (e.g., Open Singles).';
      }
      if (!startDate) {
        nextErrors.startDate = 'Please choose a tournament date.';
      }
    }

    if (step === 4) {
      if (!Number.isFinite(rules.matchDurationMinutes) || rules.matchDurationMinutes <= 0) {
        nextErrors.matchDurationMinutes = 'Duration must be greater than 0 minutes.';
      }
      if (!Number.isFinite(rules.restMinutes) || rules.restMinutes < 0) {
        nextErrors.restMinutes = 'Rest minutes cannot be negative.';
      }
      if (SPORT_RULE_PROFILES[sport].usesPointsPerGame) {
        if (!Number.isFinite(rules.pointsPerGame) || rules.pointsPerGame < 1) {
          nextErrors.pointsPerGame = 'Must be at least 1.';
        }
        if (!Number.isFinite(rules.winBy) || rules.winBy < 1) {
          nextErrors.winBy = 'Win-by margin must be at least 1.';
        }
        if (!Number.isFinite(rules.maximumPoints) || rules.maximumPoints < rules.pointsPerGame) {
          nextErrors.maximumPoints = 'Cap must be greater than or equal to points per game.';
        }
      }
      if (rules.pointsForWin <= 0) {
        nextErrors.pointsForWin = 'Win points must be greater than 0.';
      }
      if (format === 'GROUP_KNOCKOUT') {
        if (!Number.isInteger(rules.numberOfGroups) || rules.numberOfGroups < 1) {
          nextErrors.numberOfGroups = 'Must have at least 1 group (2+ recommended).';
        }
        if (!Number.isInteger(rules.qualifiersPerGroup) || rules.qualifiersPerGroup < 1) {
          nextErrors.qualifiersPerGroup = 'Must advance at least 1 qualifier per group.';
        } else if (rules.numberOfGroups * rules.qualifiersPerGroup < 2) {
          nextErrors.qualifiersPerGroup = 'Total qualifiers (groups × qualifiers) must be at least 2.';
        }
      }
      if (format === 'SWISS' && (!Number.isInteger(rules.swissRounds) || rules.swissRounds < 0)) {
        nextErrors.swissRounds = 'Swiss rounds must be 0 (auto) or a positive integer.';
      }
    }

    return nextErrors;
  };

  const handleNext = () => {
    const stepErrors = validateStep(currentStep);
    if (Object.keys(stepErrors).length > 0) {
      setErrors(stepErrors);
      return;
    }
    setErrors({});
    const nextStep = Math.min(WIZARD_STEPS.length, currentStep + 1);
    setCurrentStep(nextStep);
    setMaxVisitedStep((prev) => Math.max(prev, nextStep));
  };

  const handleBack = () => {
    setErrors({});
    setSubmitError(null);
    setCurrentStep((prev) => Math.max(1, prev - 1));
  };

  const payload: CreateTournamentPayload = useMemo(
    () => ({
      name: name.trim(),
      sport,
      category: category.trim(),
      status: initialStatus,
      rules: {
        ...rules,
        format,
        customRules: {
          ...(rules.customRules ?? {}),
          ...(description.trim() ? { description: description.trim() } : {}),
          ...(startDate ? { startDate } : {}),
        },
      },
      participants: [],
      rounds: [],
      standings: [],
      groups: [],
    }),
    [name, sport, category, initialStatus, rules, format, description, startDate],
  );

  const handleSubmit = async () => {
    const step1Errors = validateStep(1);
    const step4Errors = validateStep(4);
    const allErrors = { ...step1Errors, ...step4Errors };
    if (Object.keys(allErrors).length > 0) {
      setErrors(allErrors);
      setSubmitError('Please resolve validation errors before creating the tournament.');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const response = await createTournament(payload);
    setSubmitting(false);

    if (response.success) {
      navigate('/', {
        state: { createdTournamentName: response.data.name },
      });
    } else {
      setSubmitError(response.error);
    }
  };

  const suggestedCategories = SPORT_RULE_PROFILES[sport].suggestedCategories;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-white sm:text-2xl">
            Create Tournament
          </h2>
          <p className="text-xs text-slate-400">
            Configure tournament metadata, sport rules, competition format, and tie-breakers.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E293B] bg-[#0D1424] px-3 py-1.5 text-xs font-medium text-slate-300 transition hover:border-rose-500/40 hover:text-rose-200"
        >
          <X className="h-3.5 w-3.5" />
          <span>Cancel</span>
        </button>
      </div>

      <WizardProgress
        steps={WIZARD_STEPS}
        currentStep={currentStep}
        maxVisitedStep={maxVisitedStep}
        onStepClick={(stepId) => {
          setErrors({});
          setSubmitError(null);
          setCurrentStep(stepId);
        }}
      />

      {/* Step Body */}
      <div className="rounded-2xl border border-[#1E293B] bg-[#0D1424] p-5 sm:p-6">
        {currentStep === 1 && (
          <div className="space-y-5">
            <div>
              <h3 className="text-base font-bold text-white">1. Basic Tournament Information</h3>
              <p className="text-xs text-slate-400">
                Core metadata mapped to <code className="font-mono">Tournament</code> and{' '}
                <code className="font-mono">rules.customRules</code>.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="md:col-span-2">
                <label htmlFor="tournamentName" className="block text-xs font-medium text-slate-300">
                  Tournament Name <span className="text-rose-400">*</span>
                </label>
                <input
                  id="tournamentName"
                  type="text"
                  placeholder="e.g., IEM National Badminton Open 2026"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.name && <p className="mt-1 text-xs text-rose-400">{errors.name}</p>}
              </div>

              <div>
                <label htmlFor="tournamentCategory" className="block text-xs font-medium text-slate-300">
                  Category / Division <span className="text-rose-400">*</span>
                </label>
                <input
                  id="tournamentCategory"
                  type="text"
                  placeholder="e.g., Men's Singles, Open 11v11"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.category && <p className="mt-1 text-xs text-rose-400">{errors.category}</p>}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {suggestedCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className="rounded-md border border-[#1E293B] bg-[#080D18] px-2 py-0.5 text-[11px] text-slate-400 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="tournamentDate" className="block text-xs font-medium text-slate-300">
                    Start Date <span className="text-rose-400">*</span>
                  </label>
                  <input
                    id="tournamentDate"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                  {errors.startDate && <p className="mt-1 text-xs text-rose-400">{errors.startDate}</p>}
                </div>

                <div>
                  <label htmlFor="initialStatus" className="block text-xs font-medium text-slate-300">
                    Initial Status
                  </label>
                  <select
                    id="initialStatus"
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as TournamentStatus)}
                    className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2.5 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
                  >
                    <option value="DRAFT">DRAFT</option>
                    <option value="REGISTRATION_OPEN">REGISTRATION_OPEN</option>
                  </select>
                </div>
              </div>

              <div className="md:col-span-2">
                <label htmlFor="tournamentDescription" className="block text-xs font-medium text-slate-300">
                  Description (Optional)
                </label>
                <textarea
                  id="tournamentDescription"
                  rows={3}
                  placeholder="Venue notes, eligibility rules, or prize division details..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#1E293B] bg-[#080D18] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#00D4FF] focus:outline-none"
                />
                <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <Info className="h-3.5 w-3.5 text-[#00D4FF]" />
                  <span>
                    Stored in <code className="font-mono">rules.customRules</code> since core C++/Python{' '}
                    <code className="font-mono">Tournament</code> stores id, name, sport, category, and status.
                  </span>
                </p>
              </div>
            </div>
          </div>
        )}

        {currentStep === 2 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">2. Select Sport</h3>
              <p className="text-xs text-slate-400">
                All 7 sports implemented in <code className="font-mono">python_engine/sports/registry.py</code>{' '}
                (with native C++ support for Badminton).
              </p>
            </div>
            <SportSelectorGrid selectedSport={sport} onSelect={handleSelectSport} />
          </div>
        )}

        {currentStep === 3 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">3. Select Tournament Format</h3>
              <p className="text-xs text-slate-400">
                Choose from the 5 competition formats across <code className="font-mono">main</code> and{' '}
                <code className="font-mono">phase-8-group-stage-knockout</code>.
              </p>
            </div>
            <FormatSelectorGrid selectedFormat={format} onSelect={handleSelectFormat} />
          </div>
        )}

        {currentStep === 4 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">4. Match &amp; Format Rules</h3>
              <p className="text-xs text-slate-400">
                Configure sport-specific scoring rules, format constraints, seeding, BYEs, and tie-breakers.
              </p>
            </div>
            <RulesConfigurationStep
              sport={sport}
              format={format}
              rules={rules}
              errors={errors}
              onChange={setRules}
            />
          </div>
        )}

        {currentStep === 5 && (
          <div className="space-y-4">
            <div>
              <h3 className="text-base font-bold text-white">5. Final Review &amp; Create</h3>
              <p className="text-xs text-slate-400">
                Verify all tournament settings before saving.
              </p>
            </div>
            <ReviewStep
              payload={payload}
              description={description}
              startDate={startDate}
              adapterMode={adapterMode}
              submitError={submitError}
            />
          </div>
        )}

        {/* Footer Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#1E293B] pt-5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              Cancel
            </button>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>
            )}
          </div>

          <div>
            {currentStep < WIZARD_STEPS.length ? (
              <button
                type="button"
                onClick={handleNext}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.25)] transition hover:brightness-110"
              >
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-[#00D4FF] px-5 py-2.5 text-xs font-semibold text-slate-950 shadow-[0_0_24px_rgba(0,212,255,0.3)] transition hover:brightness-110 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>{submitting ? 'Creating...' : 'Create Tournament'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
