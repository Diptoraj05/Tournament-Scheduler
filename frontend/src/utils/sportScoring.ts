import { SPORT_CAPABILITIES } from '../types/capabilities';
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
} from '../types/sports';
import type { Match, Tournament } from '../types/tournament';

export function normalizeSportName(name: string): SportName | null {
  const cleaned = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  switch (cleaned) {
    case 'badminton':
      return 'Badminton';
    case 'football':
    case 'soccer':
      return 'Football';
    case 'cricket':
      return 'Cricket';
    case 'tennis':
      return 'Tennis';
    case 'tabletennis':
    case 'pingpong':
      return 'Table Tennis';
    case 'basketball':
      return 'Basketball';
    case 'hockey':
    case 'fieldhockey':
    case 'icehockey':
      return 'Hockey';
    default:
      return null;
  }
}

export function sportAllowsDrawsByNature(sportName: string): boolean {
  const normalized = normalizeSportName(sportName);
  if (!normalized) return false;
  return SPORT_CAPABILITIES.find((s) => s.sportName === normalized)?.allowsDrawsByNature ?? false;
}

/**
 * Mirrors python_engine/cli.py handle_record() and python_engine/tournament_engine.py:
 * - Single Elimination & Double Elimination: never allow draws.
 * - Group + Knockout: group matches allow draws iff sport allows draws; knockout stage disallows draws.
 * - Round Robin & Swiss: allow draws iff sport allows draws.
 */
export function computeAllowDrawsForMatch(
  tournament: Tournament,
  matchId: number,
  options?: { cppRoundRobinNoDraws?: boolean },
): boolean {
  const format = tournament.rules.format;
  const sportDraws = sportAllowsDrawsByNature(tournament.sport);
  if (!sportDraws) return false;

  if (format === 'SINGLE_ELIMINATION' || format === 'DOUBLE_ELIMINATION') {
    return false;
  }
  if (format === 'ROUND_ROBIN' && options?.cppRoundRobinNoDraws) {
    return false;
  }
  if (format === 'GROUP_KNOCKOUT') {
    const isGroupMatch = tournament.groups.some((g) =>
      g.rounds.some((r) => r.matches.some((m) => m.matchId === matchId)),
    );
    return isGroupMatch;
  }
  return format === 'ROUND_ROBIN' || format === 'SWISS';
}

export function findMatchLocation(
  tournament: Tournament,
  matchId: number,
): {
  match: Match;
  roundName: string;
  roundNumber: number;
  groupName?: string;
  stage: 'GROUP_STAGE' | 'KNOCKOUT' | 'MAIN';
} | null {
  for (const g of tournament.groups) {
    for (const r of g.rounds) {
      const m = r.matches.find((item) => item.matchId === matchId);
      if (m) {
        return {
          match: m,
          roundName: r.roundName,
          roundNumber: r.roundNumber,
          groupName: g.groupName,
          stage: 'GROUP_STAGE',
        };
      }
    }
  }
  for (const r of tournament.rounds) {
    const m = r.matches.find((item) => item.matchId === matchId);
    if (m) {
      return {
        match: m,
        roundName: r.roundName,
        roundNumber: r.roundNumber,
        stage: tournament.rules.format === 'GROUP_KNOCKOUT' ? 'KNOCKOUT' : 'MAIN',
      };
    }
  }
  return null;
}

function invalid(errorMessage: string, details: Record<string, unknown> = {}): ScoreValidationResult {
  return {
    isValid: false,
    winnerId: -1,
    loserId: -1,
    isDraw: false,
    p1Score: 0,
    p2Score: 0,
    summary: '',
    errorMessage,
    details,
  };
}

// ============================================================================
// 1. BADMINTON (mirrors python_engine/sports/badminton.py & BadmintonRules.h)
// ============================================================================
export function validateBadmintonScore(
  p1Id: number,
  p2Id: number,
  scoreData: BadmintonScoreData,
): ScoreValidationResult {
  const pointsToWin = 21;
  const winBy = 2;
  const maximumPoints = 30;
  const gamesToWin = 2;

  const games = scoreData?.games;
  if (!Array.isArray(games) || games.length === 0) {
    return invalid("Badminton score must contain a non-empty 'games' list.");
  }

  let p1Games = 0;
  let p2Games = 0;
  let totalP1 = 0;
  let totalP2 = 0;
  const summaries: string[] = [];

  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    if (!g || !Number.isInteger(g.score1) || !Number.isInteger(g.score2) || g.score1 < 0 || g.score2 < 0) {
      return invalid(`Game #${i + 1} scores must be non-negative integers.`);
    }
    const { score1: s1, score2: s2 } = g;
    if (s1 > maximumPoints || s2 > maximumPoints) {
      return invalid(`Game #${i + 1} score (${s1}-${s2}) exceeds maximum allowed cap of ${maximumPoints}.`);
    }
    const finished =
      (s1 >= pointsToWin || s2 >= pointsToWin) &&
      (s1 >= maximumPoints || s2 >= maximumPoints || Math.abs(s1 - s2) >= winBy);
    if (!finished) {
      return invalid(
        `Game #${i + 1} (${s1}-${s2}) is unfinished. Need ${pointsToWin} pts with ${winBy}-pt margin or ${maximumPoints} cap.`,
      );
    }

    totalP1 += s1;
    totalP2 += s2;
    summaries.push(`${s1}-${s2}`);
    if (s1 > s2) p1Games++;
    else p2Games++;

    if ((p1Games === gamesToWin || p2Games === gamesToWin) && i < games.length - 1) {
      return invalid(
        `Match was already decided after game #${i + 1} (${p1Games}-${p2Games}). Remove extra games.`,
      );
    }
  }

  if (p1Games < gamesToWin && p2Games < gamesToWin) {
    return invalid(
      `Match unfinished. Required ${gamesToWin} games to win (Best of 3), current score is ${p1Games}-${p2Games}.`,
    );
  }

  const winnerId = p1Games > p2Games ? p1Id : p2Id;
  const loserId = winnerId === p1Id ? p2Id : p1Id;

  return {
    isValid: true,
    winnerId,
    loserId,
    isDraw: false,
    p1Score: totalP1,
    p2Score: totalP2,
    summary: `${p1Games}-${p2Games} (${summaries.join(', ')})`,
    details: { p1_games: p1Games, p2_games: p2Games, game_scores: summaries },
  };
}

// ============================================================================
// 2. FOOTBALL (mirrors python_engine/sports/football.py)
// ============================================================================
export function validateFootballScore(
  p1Id: number,
  p2Id: number,
  scoreData: FootballScoreData,
  allowDraws: boolean,
): ScoreValidationResult {
  const { goals1: g1, goals2: g2, extra_time: et, penalties: pen } = scoreData ?? {};
  if (!Number.isInteger(g1) || !Number.isInteger(g2) || g1 < 0 || g2 < 0) {
    return invalid('Football regulation goals must be non-negative integers.');
  }

  let et1 = 0;
  let et2 = 0;
  let hasEt = false;
  if (et) {
    if (!Number.isInteger(et.goals1) || !Number.isInteger(et.goals2) || et.goals1 < 0 || et.goals2 < 0) {
      return invalid('Extra time goals must be non-negative integers.');
    }
    et1 = et.goals1;
    et2 = et.goals2;
    hasEt = true;
  }

  const total1 = g1 + et1;
  const total2 = g2 + et2;

  if (total1 > total2) {
    return {
      isValid: true,
      winnerId: p1Id,
      loserId: p2Id,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2}${hasEt ? ' (AET)' : ''}`,
      details: { goals1: g1, goals2: g2, et_goals1: et1, et_goals2: et2 },
    };
  }
  if (total2 > total1) {
    return {
      isValid: true,
      winnerId: p2Id,
      loserId: p1Id,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2}${hasEt ? ' (AET)' : ''}`,
      details: { goals1: g1, goals2: g2, et_goals1: et1, et_goals2: et2 },
    };
  }

  // Tied after regulation/ET
  if (pen) {
    if (!Number.isInteger(pen.goals1) || !Number.isInteger(pen.goals2) || pen.goals1 < 0 || pen.goals2 < 0) {
      return invalid('Penalty shootout scores must be non-negative integers.');
    }
    if (pen.goals1 === pen.goals2) {
      return invalid('Penalty shootout cannot end in a tie.');
    }
    const winnerId = pen.goals1 > pen.goals2 ? p1Id : p2Id;
    const loserId = winnerId === p1Id ? p2Id : p1Id;
    return {
      isValid: true,
      winnerId,
      loserId,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2} (Pens: ${pen.goals1}-${pen.goals2})`,
      details: {
        goals1: g1,
        goals2: g2,
        et_goals1: et1,
        et_goals2: et2,
        penalties1: pen.goals1,
        penalties2: pen.goals2,
      },
    };
  }

  if (allowDraws) {
    return {
      isValid: true,
      winnerId: -1,
      loserId: -1,
      isDraw: true,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2} (Draw)`,
      details: { goals1: g1, goals2: g2, et_goals1: et1, et_goals2: et2 },
    };
  }

  return invalid(
    `Match ended in a ${total1}-${total2} draw, but knockout rules require a winner. Extra time or penalty shootout is required.`,
  );
}

// ============================================================================
// 3. CRICKET (mirrors python_engine/sports/cricket.py)
// ============================================================================
export function validateCricketScore(
  p1Id: number,
  p2Id: number,
  scoreData: CricketScoreData,
  allowDraws: boolean,
): ScoreValidationResult {
  const maxOvers = 20.0;
  const maxWickets = 10;
  const inn1 = scoreData?.innings1;
  const inn2 = scoreData?.innings2;

  if (!inn1 || !inn2) {
    return invalid("Cricket score must contain 'innings1' and 'innings2'.");
  }

  const { runs: r1, wickets: w1, overs: o1 } = inn1;
  const { runs: r2, wickets: w2, overs: o2 } = inn2;

  if (
    !Number.isInteger(r1) ||
    !Number.isInteger(r2) ||
    !Number.isInteger(w1) ||
    !Number.isInteger(w2) ||
    !Number.isFinite(o1) ||
    !Number.isFinite(o2)
  ) {
    return invalid('Runs and wickets must be integers; overs must be numeric.');
  }

  if (r1 < 0 || r2 < 0 || w1 < 0 || w2 < 0 || o1 < 0 || o2 < 0) {
    return invalid('Runs, wickets, and overs cannot be negative.');
  }
  if (w1 > maxWickets || w2 > maxWickets) {
    return invalid(`Wickets cannot exceed maximum of ${maxWickets}: (${w1}, ${w2}).`);
  }
  if (o1 > maxOvers + 0.5 || o2 > maxOvers + 0.5) {
    return invalid(`Overs cannot exceed scheduled maximum of ${maxOvers} overs (T20 default).`);
  }

  const inn1Str = `${r1}/${w1} (${o1} ov)`;
  const inn2Str = `${r2}/${w2} (${o2} ov)`;

  if (r1 > r2) {
    return {
      isValid: true,
      winnerId: p1Id,
      loserId: p2Id,
      isDraw: false,
      p1Score: r1,
      p2Score: r2,
      summary: `Side 1 won by ${r1 - r2} runs (${inn1Str} vs ${inn2Str})`,
      details: { innings1: inn1, innings2: inn2 },
    };
  }
  if (r2 > r1) {
    return {
      isValid: true,
      winnerId: p2Id,
      loserId: p1Id,
      isDraw: false,
      p1Score: r1,
      p2Score: r2,
      summary: `Side 2 won by ${maxWickets - w2} wickets (${inn2Str} vs ${inn1Str})`,
      details: { innings1: inn1, innings2: inn2 },
    };
  }

  const so = scoreData.super_over;
  if (so) {
    if (!Number.isInteger(so.runs1) || !Number.isInteger(so.runs2) || so.runs1 < 0 || so.runs2 < 0) {
      return invalid('Super Over runs must be non-negative integers.');
    }
    if (so.runs1 === so.runs2) {
      return invalid('Super over cannot end in equal runs without a secondary tiebreak.');
    }
    const winnerId = so.runs1 > so.runs2 ? p1Id : p2Id;
    const loserId = winnerId === p1Id ? p2Id : p1Id;
    return {
      isValid: true,
      winnerId,
      loserId,
      isDraw: false,
      p1Score: r1,
      p2Score: r2,
      summary: `Match tied ${r1}-${r2}; won on Super Over (${so.runs1}-${so.runs2})`,
      details: { innings1: inn1, innings2: inn2, super_over: so },
    };
  }

  if (allowDraws) {
    return {
      isValid: true,
      winnerId: -1,
      loserId: -1,
      isDraw: true,
      p1Score: r1,
      p2Score: r2,
      summary: `Match Tied (${inn1Str} vs ${inn2Str})`,
      details: { innings1: inn1, innings2: inn2 },
    };
  }

  return invalid(`Match tied ${r1}-${r2}, but competition requires a winner. Super Over required.`);
}

// ============================================================================
// 4. TENNIS (mirrors python_engine/sports/tennis.py)
// ============================================================================
export function validateTennisScore(
  p1Id: number,
  p2Id: number,
  scoreData: TennisScoreData,
): ScoreValidationResult {
  const gamesPerSet = 6;
  const setsToWin = 2;
  const sets = scoreData?.sets;

  if (!Array.isArray(sets) || sets.length === 0) {
    return invalid("Tennis score must contain a non-empty 'sets' list.");
  }

  let p1Sets = 0;
  let p2Sets = 0;
  let totalG1 = 0;
  let totalG2 = 0;
  const setStrings: string[] = [];

  for (let i = 0; i < sets.length; i++) {
    const s = sets[i];
    if (!s || !Number.isInteger(s.g1) || !Number.isInteger(s.g2) || s.g1 < 0 || s.g2 < 0) {
      return invalid(`Set #${i + 1} game scores must be non-negative integers.`);
    }
    const { g1, g2 } = s;
    const isAdvantageSet = (g1 >= gamesPerSet || g2 >= gamesPerSet) && Math.abs(g1 - g2) >= 2;
    const isTiebreakSet =
      (g1 === gamesPerSet + 1 && g2 === gamesPerSet) ||
      (g2 === gamesPerSet + 1 && g1 === gamesPerSet);

    if (!isAdvantageSet && !isTiebreakSet) {
      return invalid(`Set #${i + 1} score (${g1}-${g2}) is invalid or unfinished in standard tennis.`);
    }

    totalG1 += g1;
    totalG2 += g2;
    setStrings.push(`${g1}-${g2}`);
    if (g1 > g2) p1Sets++;
    else p2Sets++;

    if ((p1Sets === setsToWin || p2Sets === setsToWin) && i < sets.length - 1) {
      return invalid(`Match was already decided after set #${i + 1} (${p1Sets}-${p2Sets}). Extra sets played.`);
    }
  }

  if (p1Sets < setsToWin && p2Sets < setsToWin) {
    return invalid(`Match unfinished. Required ${setsToWin} sets to win, current score is ${p1Sets}-${p2Sets}.`);
  }

  const winnerId = p1Sets > p2Sets ? p1Id : p2Id;
  const loserId = winnerId === p1Id ? p2Id : p1Id;

  return {
    isValid: true,
    winnerId,
    loserId,
    isDraw: false,
    p1Score: totalG1,
    p2Score: totalG2,
    summary: `${p1Sets}-${p2Sets} (${setStrings.join(' ')})`,
    details: { p1_sets: p1Sets, p2_sets: p2Sets, set_scores: setStrings },
  };
}

// ============================================================================
// 5. TABLE TENNIS (mirrors python_engine/sports/table_tennis.py)
// ============================================================================
export function validateTableTennisScore(
  p1Id: number,
  p2Id: number,
  scoreData: TableTennisScoreData,
): ScoreValidationResult {
  const pointsToWin = 11;
  const winBy = 2;
  const gamesToWin = 3; // Best of 5 default

  const games = scoreData?.games;
  if (!Array.isArray(games) || games.length === 0) {
    return invalid("Table Tennis score must contain a non-empty 'games' list.");
  }

  let p1Games = 0;
  let p2Games = 0;
  let totalP1 = 0;
  let totalP2 = 0;
  const summaries: string[] = [];

  for (let i = 0; i < games.length; i++) {
    const g = games[i];
    if (!g || !Number.isInteger(g.s1) || !Number.isInteger(g.s2) || g.s1 < 0 || g.s2 < 0) {
      return invalid(`Game #${i + 1} scores must be non-negative integers.`);
    }
    const { s1, s2 } = g;
    const finished = (s1 >= pointsToWin || s2 >= pointsToWin) && Math.abs(s1 - s2) >= winBy;
    if (!finished) {
      return invalid(
        `Game #${i + 1} score (${s1}-${s2}) is unfinished in Table Tennis (need ${pointsToWin} with ${winBy}-pt margin).`,
      );
    }

    totalP1 += s1;
    totalP2 += s2;
    summaries.push(`${s1}-${s2}`);
    if (s1 > s2) p1Games++;
    else p2Games++;

    if ((p1Games === gamesToWin || p2Games === gamesToWin) && i < games.length - 1) {
      return invalid(`Match was already decided after game #${i + 1} (${p1Games}-${p2Games}). Extra games played.`);
    }
  }

  if (p1Games < gamesToWin && p2Games < gamesToWin) {
    return invalid(`Match unfinished. Required ${gamesToWin} games to win (Best of 5), current score is ${p1Games}-${p2Games}.`);
  }

  const winnerId = p1Games > p2Games ? p1Id : p2Id;
  const loserId = winnerId === p1Id ? p2Id : p1Id;

  return {
    isValid: true,
    winnerId,
    loserId,
    isDraw: false,
    p1Score: totalP1,
    p2Score: totalP2,
    summary: `${p1Games}-${p2Games} (${summaries.join(', ')})`,
    details: { p1_games: p1Games, p2_games: p2Games, game_scores: summaries },
  };
}

// ============================================================================
// 6. BASKETBALL (mirrors python_engine/sports/basketball.py)
// ============================================================================
export function validateBasketballScore(
  p1Id: number,
  p2Id: number,
  scoreData: BasketballScoreData,
): ScoreValidationResult {
  let pts1 = scoreData?.points1;
  let pts2 = scoreData?.points2;

  if ((pts1 === undefined || pts2 === undefined) && Array.isArray(scoreData?.quarters)) {
    pts1 = scoreData.quarters.reduce((sum, q) => sum + q[0], 0);
    pts2 = scoreData.quarters.reduce((sum, q) => sum + q[1], 0);
    if (Array.isArray(scoreData.overtimes)) {
      pts1 += scoreData.overtimes.reduce((sum, ot) => sum + ot[0], 0);
      pts2 += scoreData.overtimes.reduce((sum, ot) => sum + ot[1], 0);
    }
  }

  if (pts1 === undefined || pts2 === undefined || !Number.isInteger(pts1) || !Number.isInteger(pts2) || pts1 < 0 || pts2 < 0) {
    return invalid('Basketball points must be non-negative integers.');
  }

  if (Array.isArray(scoreData?.quarters)) {
    for (let i = 0; i < scoreData.quarters.length; i++) {
      const [q1, q2] = scoreData.quarters[i];
      if (!Number.isInteger(q1) || !Number.isInteger(q2) || q1 < 0 || q2 < 0) {
        return invalid(`Quarter ${i + 1} scores must be non-negative integers.`);
      }
    }
  }

  if (pts1 === pts2) {
    return invalid(
      `A basketball match cannot end in a tie (${pts1}-${pts2}). Overtime periods must be played until a winner is decided.`,
    );
  }

  const otCount = scoreData.overtime_count ?? (scoreData.overtimes ? scoreData.overtimes.length : 0);
  const winnerId = pts1 > pts2 ? p1Id : p2Id;
  const loserId = winnerId === p1Id ? p2Id : p1Id;

  return {
    isValid: true,
    winnerId,
    loserId,
    isDraw: false,
    p1Score: pts1,
    p2Score: pts2,
    summary: `${pts1}-${pts2}${otCount > 0 ? ` (${otCount}OT)` : ''}`,
    details: { points1: pts1, points2: pts2, overtime_count: otCount },
  };
}

// ============================================================================
// 7. HOCKEY (mirrors python_engine/sports/hockey.py)
// ============================================================================
export function validateHockeyScore(
  p1Id: number,
  p2Id: number,
  scoreData: HockeyScoreData,
  allowDraws: boolean,
): ScoreValidationResult {
  let g1 = scoreData?.goals1;
  let g2 = scoreData?.goals2;

  if ((g1 === undefined || g2 === undefined) && Array.isArray(scoreData?.periods)) {
    g1 = scoreData.periods.reduce((sum, p) => sum + p[0], 0);
    g2 = scoreData.periods.reduce((sum, p) => sum + p[1], 0);
  }

  if (g1 === undefined || g2 === undefined || !Number.isInteger(g1) || !Number.isInteger(g2) || g1 < 0 || g2 < 0) {
    return invalid('Hockey regulation goals must be non-negative integers.');
  }

  let ot1 = 0;
  let ot2 = 0;
  let hasOt = false;
  if (scoreData.overtime) {
    if (
      !Number.isInteger(scoreData.overtime.goals1) ||
      !Number.isInteger(scoreData.overtime.goals2) ||
      scoreData.overtime.goals1 < 0 ||
      scoreData.overtime.goals2 < 0
    ) {
      return invalid('Overtime goals must be non-negative integers.');
    }
    ot1 = scoreData.overtime.goals1;
    ot2 = scoreData.overtime.goals2;
    hasOt = true;
  }

  const total1 = g1 + ot1;
  const total2 = g2 + ot2;

  if (total1 > total2) {
    return {
      isValid: true,
      winnerId: p1Id,
      loserId: p2Id,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2}${hasOt ? ' (OT)' : ''}`,
      details: { goals1: g1, goals2: g2, ot1, ot2 },
    };
  }
  if (total2 > total1) {
    return {
      isValid: true,
      winnerId: p2Id,
      loserId: p1Id,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2}${hasOt ? ' (OT)' : ''}`,
      details: { goals1: g1, goals2: g2, ot1, ot2 },
    };
  }

  if (scoreData.shootout) {
    const so = scoreData.shootout;
    if (!Number.isInteger(so.goals1) || !Number.isInteger(so.goals2) || so.goals1 < 0 || so.goals2 < 0) {
      return invalid('Shootout goals must be non-negative integers.');
    }
    if (so.goals1 === so.goals2) {
      return invalid('Penalty shootout cannot end in a tie.');
    }
    const winnerId = so.goals1 > so.goals2 ? p1Id : p2Id;
    const loserId = winnerId === p1Id ? p2Id : p1Id;
    return {
      isValid: true,
      winnerId,
      loserId,
      isDraw: false,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2} (SO: ${so.goals1}-${so.goals2})`,
      details: { goals1: g1, goals2: g2, shootout1: so.goals1, shootout2: so.goals2 },
    };
  }

  if (allowDraws) {
    return {
      isValid: true,
      winnerId: -1,
      loserId: -1,
      isDraw: true,
      p1Score: total1,
      p2Score: total2,
      summary: `${total1}-${total2} (Draw)`,
      details: { goals1: g1, goals2: g2 },
    };
  }

  return invalid(
    `Match ended in a ${total1}-${total2} draw, but competition rules require a winner. Overtime or penalty shootout is required.`,
  );
}

// ============================================================================
// DISPATCHER
// ============================================================================
export function validateSportScore(
  sportName: string,
  participant1Id: number,
  participant2Id: number,
  scoreData: SportScoreData,
  allowDraws: boolean,
): ScoreValidationResult {
  const sport = normalizeSportName(sportName);
  switch (sport) {
    case 'Badminton':
      return validateBadmintonScore(participant1Id, participant2Id, scoreData as BadmintonScoreData);
    case 'Football':
      return validateFootballScore(participant1Id, participant2Id, scoreData as FootballScoreData, allowDraws);
    case 'Cricket':
      return validateCricketScore(participant1Id, participant2Id, scoreData as CricketScoreData, allowDraws);
    case 'Tennis':
      return validateTennisScore(participant1Id, participant2Id, scoreData as TennisScoreData);
    case 'Table Tennis':
      return validateTableTennisScore(participant1Id, participant2Id, scoreData as TableTennisScoreData);
    case 'Basketball':
      return validateBasketballScore(participant1Id, participant2Id, scoreData as BasketballScoreData);
    case 'Hockey':
      return validateHockeyScore(participant1Id, participant2Id, scoreData as HockeyScoreData, allowDraws);
    default:
      return invalid(`Unknown sport '${sportName}'.`);
  }
}
