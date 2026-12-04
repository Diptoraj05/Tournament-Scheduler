import { AlertTriangle, Info } from 'lucide-react';
import {
  BYE_POLICY_CAPABILITIES,
  SEEDING_CAPABILITIES,
  SPORT_CAPABILITIES,
  TIE_BREAK_LABELS,
} from '../../types/capabilities';
import type {
  ByePolicy,
  MatchFormat,
  SeedingMethod,
  TieBreakMethod,
  TournamentFormat,
} from '../../types/enums';
import type { SportName } from '../../types/sports';
import type { TournamentRules } from '../../types/tournament';
import { SPORT_RULE_PROFILES } from '../../utils/sportDefaults';

interface RulesConfigurationStepProps {
  sport: SportName;
  format: TournamentFormat;
  rules: TournamentRules;
  errors: Record<string, string>;
  onChange: (updated: TournamentRules) => void;
}

export function RulesConfigurationStep({
  sport,
  format,
  rules,
  errors,
  onChange,
}: RulesConfigurationStepProps) {
  const sportCap = SPORT_CAPABILITIES.find((s) => s.sportName === sport)!;
  const profile = SPORT_RULE_PROFILES[sport];

  const formatSupportsDraws =
    format === 'ROUND_ROBIN' || format === 'SWISS' || format === 'GROUP_KNOCKOUT';
  const drawsEffective = sportCap.allowsDrawsByNature && formatSupportsDraws;

  const updateField = <K extends keyof TournamentRules>(key: K, value: TournamentRules[K]) => {
    onChange({ ...rules, [key]: value });
  };

  const selectedSeedingCap = SEEDING_CAPABILITIES.find((s) => s.method === rules.seedingMethod);
  const selectedByeCap = BYE_POLICY_CAPABILITIES.find((b) => b.policy === rules.byePolicy);

  return (
    <div className="space-y-6">
      {/* Sport-Specific Match Rules */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#1E293B] pb-3">
          <div>
            <h3 className="text-sm font-semibold text-white">
              {sport} Match Rules &amp; Timing
            </h3>
            <p className="text-xs text-slate-400">
              Maps directly to <code className="font-mono text-slate-300">TournamentRules</code> in C++ &amp; Python.
            </p>
          </div>
          <span className="rounded-md border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-2.5 py-0.5 text-[11px] font-mono text-[#00D4FF]">
            {sportCap.allowsDrawsByNature ? 'Draw-Capable Sport' : 'Winner-Required Sport'}
          </span>
        </div>

        <div className="mt-4 rounded-xl border border-cyan-500/20 bg-cyan-950/15 p-3 text-xs text-slate-300">
          <div className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#00D4FF]" />
            <span>{profile.validatorNote}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="matchFormat" className="block text-xs font-medium text-slate-300">
              Match Format
            </label>
            <select
              id="matchFormat"
              value={rules.matchFormat}
              onChange={(e) => updateField('matchFormat', e.target.value as MatchFormat)}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            >
              <option value="BEST_OF_1">BEST_OF_1 (Single Game/Match)</option>
              <option value="BEST_OF_3">BEST_OF_3</option>
              <option value="BEST_OF_5">BEST_OF_5</option>
            </select>
          </div>

          <div>
            <label htmlFor="matchDurationMinutes" className="block text-xs font-medium text-slate-300">
              Match Duration (minutes)
            </label>
            <input
              id="matchDurationMinutes"
              type="number"
              min={5}
              value={rules.matchDurationMinutes}
              onChange={(e) => updateField('matchDurationMinutes', Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
            {errors.matchDurationMinutes && (
              <p className="mt-1 text-[11px] text-rose-400">{errors.matchDurationMinutes}</p>
            )}
          </div>

          <div>
            <label htmlFor="restMinutes" className="block text-xs font-medium text-slate-300">
              Minimum Rest Period (minutes)
            </label>
            <input
              id="restMinutes"
              type="number"
              min={0}
              value={rules.restMinutes}
              onChange={(e) => updateField('restMinutes', Number(e.target.value))}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
            />
            {errors.restMinutes && (
              <p className="mt-1 text-[11px] text-rose-400">{errors.restMinutes}</p>
            )}
          </div>

          {profile.usesPointsPerGame && (
            <>
              <div>
                <label htmlFor="pointsPerGame" className="block text-xs font-medium text-slate-300">
                  {sport === 'Tennis' ? 'Games Per Set' : 'Points Per Game'}
                </label>
                <input
                  id="pointsPerGame"
                  type="number"
                  min={1}
                  value={rules.pointsPerGame}
                  onChange={(e) => updateField('pointsPerGame', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.pointsPerGame && (
                  <p className="mt-1 text-[11px] text-rose-400">{errors.pointsPerGame}</p>
                )}
              </div>

              <div>
                <label htmlFor="winBy" className="block text-xs font-medium text-slate-300">
                  Win-By Margin
                </label>
                <input
                  id="winBy"
                  type="number"
                  min={1}
                  value={rules.winBy}
                  onChange={(e) => updateField('winBy', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.winBy && <p className="mt-1 text-[11px] text-rose-400">{errors.winBy}</p>}
              </div>

              <div>
                <label htmlFor="maximumPoints" className="block text-xs font-medium text-slate-300">
                  {sport === 'Tennis' ? 'Tie-Break Cap (Games)' : 'Maximum Points Cap'}
                </label>
                <input
                  id="maximumPoints"
                  type="number"
                  min={1}
                  value={rules.maximumPoints}
                  onChange={(e) => updateField('maximumPoints', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.maximumPoints && (
                  <p className="mt-1 text-[11px] text-rose-400">{errors.maximumPoints}</p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Standings Points */}
        {formatSupportsDraws && (
          <div className="mt-5 border-t border-[#1E293B] pt-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                Table Points Configuration
              </span>
              {!sportCap.allowsDrawsByNature && (
                <span className="text-[11px] text-slate-400">
                  {sport} disallows draws — draw points stay 0.
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pointsForWin" className="block text-xs font-medium text-slate-300">
                  Points for Win
                </label>
                <input
                  id="pointsForWin"
                  type="number"
                  step="0.5"
                  min={0.5}
                  value={rules.pointsForWin}
                  onChange={(e) => updateField('pointsForWin', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
                {errors.pointsForWin && (
                  <p className="mt-1 text-[11px] text-rose-400">{errors.pointsForWin}</p>
                )}
              </div>

              <div>
                <label htmlFor="pointsForDraw" className="block text-xs font-medium text-slate-300">
                  Points for Draw
                </label>
                <input
                  id="pointsForDraw"
                  type="number"
                  step="0.5"
                  min={0}
                  disabled={!drawsEffective}
                  value={drawsEffective ? rules.pointsForDraw : 0}
                  onChange={(e) => updateField('pointsForDraw', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div>
                <label htmlFor="pointsForLoss" className="block text-xs font-medium text-slate-300">
                  Points for Loss
                </label>
                <input
                  id="pointsForLoss"
                  type="number"
                  step="0.5"
                  min={0}
                  value={rules.pointsForLoss}
                  onChange={(e) => updateField('pointsForLoss', Number(e.target.value))}
                  className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Format-Specific Settings */}
      {(format === 'GROUP_KNOCKOUT' || format === 'SWISS' || format === 'DOUBLE_ELIMINATION') && (
        <section className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5">
          <h3 className="text-sm font-semibold text-white">
            Format-Specific Settings ({format.replace(/_/g, ' ')})
          </h3>

          {format === 'GROUP_KNOCKOUT' && (
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="numberOfGroups" className="block text-xs font-medium text-slate-300">
                    Number of Groups
                  </label>
                  <input
                    id="numberOfGroups"
                    type="number"
                    min={1}
                    max={26}
                    value={rules.numberOfGroups}
                    onChange={(e) => updateField('numberOfGroups', Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                  {errors.numberOfGroups && (
                    <p className="mt-1 text-[11px] text-rose-400">{errors.numberOfGroups}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="qualifiersPerGroup" className="block text-xs font-medium text-slate-300">
                    Qualifiers Per Group
                  </label>
                  <input
                    id="qualifiersPerGroup"
                    type="number"
                    min={1}
                    value={rules.qualifiersPerGroup}
                    onChange={(e) => updateField('qualifiersPerGroup', Number(e.target.value))}
                    className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                  {errors.qualifiersPerGroup && (
                    <p className="mt-1 text-[11px] text-rose-400">{errors.qualifiersPerGroup}</p>
                  )}
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Total knockout qualifiers: <strong className="text-[#00D4FF]">{rules.numberOfGroups * rules.qualifiersPerGroup}</strong> (must be at least 2; each group needs at least 2 participants). Note: <code className="font-mono">main</code> branch requires equal group sizes, while <code className="font-mono">phase-8</code> supports uneven groups.
              </p>
            </div>
          )}

          {format === 'SWISS' && (
            <div className="mt-4 max-w-sm">
              <label htmlFor="swissRounds" className="block text-xs font-medium text-slate-300">
                Swiss Rounds (0 = Auto)
              </label>
              <input
                id="swissRounds"
                type="number"
                min={0}
                value={rules.swissRounds}
                onChange={(e) => updateField('swissRounds', Number(e.target.value))}
                className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs tabular-nums text-white focus:border-[#00D4FF] focus:outline-none"
              />
              {errors.swissRounds && (
                <p className="mt-1 text-[11px] text-rose-400">{errors.swissRounds}</p>
              )}
              <p className="mt-1.5 text-[11px] text-slate-400">
                Set to <code className="font-mono">0</code> to let Python SwissSystem calculate{' '}
                <code className="font-mono">max(3, ceil(log2(N)))</code> automatically.
              </p>
            </div>
          )}

          {format === 'DOUBLE_ELIMINATION' && (
            <div className="mt-4 flex items-start gap-3 rounded-xl border border-[#1E293B] bg-[#080D18] p-4">
              <input
                id="allowGrandFinalReset"
                type="checkbox"
                checked={rules.allowGrandFinalReset}
                onChange={(e) => updateField('allowGrandFinalReset', e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-[#00D4FF]"
              />
              <div>
                <label htmlFor="allowGrandFinalReset" className="text-xs font-semibold text-white">
                  Enable Grand Final Bracket Reset
                </label>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  When enabled, if the Losers Bracket champion wins the Grand Final, a decisive Reset Final is triggered (enforcing strict 2-loss elimination).
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Seeding, BYE Policy & Tie-Break */}
      <section className="rounded-2xl border border-[#1E293B] bg-[#0B1220] p-5">
        <h3 className="text-sm font-semibold text-white">Seeding, BYE Policy &amp; Tie-Breakers</h3>
        <p className="text-xs text-slate-400">
          Unsupported backend enums are clearly labeled so there are no surprises when executing fixtures.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label htmlFor="seedingMethod" className="block text-xs font-medium text-slate-300">
              Seeding Method
            </label>
            <select
              id="seedingMethod"
              value={rules.seedingMethod}
              onChange={(e) => updateField('seedingMethod', e.target.value as SeedingMethod)}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            >
              {SEEDING_CAPABILITIES.map((s) => (
                <option key={s.method} value={s.method}>
                  {s.label} {s.backendImplemented ? '(Backend Supported)' : '(Enum Only)'}
                </option>
              ))}
            </select>
            {selectedSeedingCap && !selectedSeedingCap.backendImplemented && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{selectedSeedingCap.note}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="byePolicy" className="block text-xs font-medium text-slate-300">
              BYE Allocation Policy
            </label>
            <select
              id="byePolicy"
              value={rules.byePolicy}
              onChange={(e) => updateField('byePolicy', e.target.value as ByePolicy)}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            >
              {BYE_POLICY_CAPABILITIES.map((b) => (
                <option key={b.policy} value={b.policy}>
                  {b.label} {b.backendImplemented ? '(Backend Supported)' : '(Enum Only)'}
                </option>
              ))}
            </select>
            {selectedByeCap && !selectedByeCap.backendImplemented && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{selectedByeCap.note}</span>
              </p>
            )}
          </div>

          <div>
            <label htmlFor="tieBreakMethod" className="block text-xs font-medium text-slate-300">
              Standings Tie-Break Method
            </label>
            <select
              id="tieBreakMethod"
              value={rules.tieBreakMethod}
              onChange={(e) => updateField('tieBreakMethod', e.target.value as TieBreakMethod)}
              className="mt-1.5 w-full rounded-lg border border-[#1E293B] bg-[#080D18] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
            >
              {(Object.keys(TIE_BREAK_LABELS) as TieBreakMethod[]).map((method) => {
                const info = TIE_BREAK_LABELS[method];
                return (
                  <option key={method} value={method}>
                    {info.label}
                  </option>
                );
              })}
            </select>
            {TIE_BREAK_LABELS[rules.tieBreakMethod].pythonOnly && format !== 'SWISS' && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {rules.tieBreakMethod} is implemented in Python Swiss/Standings only, not in C++ TournamentEngine.
                </span>
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
