import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ShieldCheck, Trophy } from 'lucide-react';
import type {
  BadmintonScoreData,
  BasketballScoreData,
  CricketScoreData,
  FootballScoreData,
  HockeyScoreData,
  ScoreValidationResult,
  SportName,
  SportScoreData,
  TableTennisScoreData,
  TennisScoreData,
} from '../../types/sports';
import { normalizeSportName } from '../../utils/sportScoring';
import { BadmintonScoreForm } from './BadmintonScoreForm';
import { BasketballScoreForm } from './BasketballScoreForm';
import { CricketScoreForm } from './CricketScoreForm';
import { FootballScoreForm } from './FootballScoreForm';
import { HockeyScoreForm } from './HockeyScoreForm';
import { TableTennisScoreForm } from './TableTennisScoreForm';
import { TennisScoreForm } from './TennisScoreForm';

export function createInitialScoreData(sportName: string): SportScoreData {
  const sport: SportName | null = normalizeSportName(sportName);
  switch (sport) {
    case 'Badminton':
      return { games: [{ score1: 21, score2: 18 }, { score1: 21, score2: 16 }] } satisfies BadmintonScoreData;
    case 'Football':
      return { goals1: 0, goals2: 0 } satisfies FootballScoreData;
    case 'Cricket':
      return {
        innings1: { runs: 0, wickets: 0, overs: 20 },
        innings2: { runs: 0, wickets: 0, overs: 20 },
      } satisfies CricketScoreData;
    case 'Tennis':
      return { sets: [{ g1: 6, g2: 4 }, { g1: 6, g2: 3 }] } satisfies TennisScoreData;
    case 'Table Tennis':
      return {
        games: [{ s1: 11, s2: 8 }, { s1: 11, s2: 7 }, { s1: 11, s2: 9 }],
      } satisfies TableTennisScoreData;
    case 'Basketball':
      return {
        quarters: [
          [0, 0],
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        overtimes: [],
        points1: 0,
        points2: 0,
        overtime_count: 0,
      } satisfies BasketballScoreData;
    case 'Hockey':
      return {
        periods: [
          [0, 0],
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        goals1: 0,
        goals2: 0,
      } satisfies HockeyScoreData;
    default:
      return {};
  }
}

interface SportScoreFormProps {
  matchId: number;
  sportName: string;
  p1Id: number;
  p2Id: number;
  p1Name: string;
  p2Name: string;
  allowDraws: boolean;
  onValidate: (scoreData: SportScoreData) => Promise<{ ok: boolean; result?: ScoreValidationResult; error?: string }>;
  onSubmit: (scoreData: SportScoreData) => Promise<{ ok: boolean; error?: string }>;
}

export function SportScoreForm({
  matchId,
  sportName,
  p1Id,
  p2Id,
  p1Name,
  p2Name,
  allowDraws,
  onValidate,
  onSubmit,
}: SportScoreFormProps) {
  const [scoreData, setScoreData] = useState<SportScoreData>(() => createInitialScoreData(sportName));
  const [validationResult, setValidationResult] = useState<ScoreValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setScoreData(createInitialScoreData(sportName));
    setValidationResult(null);
    setError(null);
  }, [matchId, sportName]);

  const handleScoreChange = (next: SportScoreData) => {
    setScoreData(next);
    setValidationResult(null);
    setError(null);
  };

  const handleValidateClick = async () => {
    setError(null);
    setBusy(true);
    const res = await onValidate(scoreData);
    setBusy(false);
    if (res.ok && res.result) {
      setValidationResult(res.result);
    } else {
      setValidationResult(null);
      setError(res.error || 'Score validation failed.');
    }
  };

  const handleRecordClick = async () => {
    setError(null);
    setBusy(true);
    const val = await onValidate(scoreData);
    if (!val.ok || !val.result) {
      setBusy(false);
      setValidationResult(null);
      setError(val.error || 'Cannot record an invalid score.');
      return;
    }
    setValidationResult(val.result);
    const rec = await onSubmit(scoreData);
    setBusy(false);
    if (!rec.ok) {
      setError(rec.error || 'Failed to record match result.');
    }
  };

  const sport = normalizeSportName(sportName);

  const renderForm = () => {
    switch (sport) {
      case 'Badminton':
        return (
          <BadmintonScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            value={scoreData as BadmintonScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Football':
        return (
          <FootballScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            allowDraws={allowDraws}
            value={scoreData as FootballScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Cricket':
        return (
          <CricketScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            allowDraws={allowDraws}
            value={scoreData as CricketScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Tennis':
        return (
          <TennisScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            value={scoreData as TennisScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Table Tennis':
        return (
          <TableTennisScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            value={scoreData as TableTennisScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Basketball':
        return (
          <BasketballScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            value={scoreData as BasketballScoreData}
            onChange={handleScoreChange}
          />
        );
      case 'Hockey':
        return (
          <HockeyScoreForm
            p1Name={p1Name}
            p2Name={p2Name}
            allowDraws={allowDraws}
            value={scoreData as HockeyScoreData}
            onChange={handleScoreChange}
          />
        );
      default:
        return (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-4 text-xs text-rose-200">
            Unsupported sport: {sportName}
          </div>
        );
    }
  };

  const resolvedOutcomeLabel = validationResult
    ? validationResult.isDraw
      ? 'Draw (No Winner)'
      : validationResult.winnerId === p1Id
        ? `Winner: ${p1Name} (#${p1Id})`
        : `Winner: ${p2Name} (#${p2Id})`
    : null;

  return (
    <div className="space-y-4">
      {renderForm()}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{error}</span>
        </div>
      )}

      {validationResult && validationResult.isValid && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/25 p-3.5 text-xs text-emerald-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              <span>Valid Score — {resolvedOutcomeLabel}</span>
            </span>
            <span className="font-mono text-[#00D4FF]">{validationResult.summary}</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#1E293B] pt-4">
        <button
          type="button"
          disabled={busy || !sport}
          onClick={() => void handleValidateClick()}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#1E293B] bg-[#080D18] px-4 py-2 text-xs font-medium text-slate-200 transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF] disabled:opacity-50"
        >
          <ShieldCheck className="h-4 w-4" />
          <span>Validate Score</span>
        </button>
        <button
          type="button"
          disabled={busy || !sport}
          onClick={() => void handleRecordClick()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#00D4FF] to-[#2563EB] px-5 py-2 text-xs font-semibold text-slate-950 shadow-[0_0_20px_rgba(0,212,255,0.22)] transition hover:brightness-110 disabled:opacity-50"
        >
          <Trophy className="h-4 w-4" />
          <span>{busy ? 'Recording...' : 'Record Result'}</span>
        </button>
      </div>
    </div>
  );
}
