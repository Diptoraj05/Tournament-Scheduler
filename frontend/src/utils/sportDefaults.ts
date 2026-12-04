import type { MatchFormat, TieBreakMethod, TournamentFormat } from '../types/enums';
import type { SportName } from '../types/sports';
import type { TournamentRules } from '../types/tournament';

export interface SportRuleProfile {
  sportName: SportName;
  usesPointsPerGame: boolean;
  defaultMatchFormat: MatchFormat;
  defaultPointsPerGame: number;
  defaultWinBy: number;
  defaultMaximumPoints: number;
  defaultMatchDurationMinutes: number;
  defaultRestMinutes: number;
  defaultPointsForWin: number;
  defaultPointsForDraw: number;
  defaultPointsForLoss: number;
  defaultTieBreak: TieBreakMethod;
  suggestedCategories: string[];
  validatorNote: string;
}

export const SPORT_RULE_PROFILES: Record<SportName, SportRuleProfile> = {
  Badminton: {
    sportName: 'Badminton',
    usesPointsPerGame: true,
    defaultMatchFormat: 'BEST_OF_3',
    defaultPointsPerGame: 21,
    defaultWinBy: 2,
    defaultMaximumPoints: 30,
    defaultMatchDurationMinutes: 45,
    defaultRestMinutes: 30,
    defaultPointsForWin: 1,
    defaultPointsForDraw: 0,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'POINT_DIFFERENCE',
    suggestedCategories: ["Men's Singles", "Women's Singles", "Men's Doubles", 'Mixed Doubles'],
    validatorNote:
      'Matches C++ BadmintonRules.h and Python Badminton (21 pts, win by 2, cap at 30, Best of 3). Note: Python Badminton validator uses constructor defaults (21/2/30/Bo3) rather than overriding from TournamentRules.',
  },
  Football: {
    sportName: 'Football',
    usesPointsPerGame: false,
    defaultMatchFormat: 'BEST_OF_1',
    defaultPointsPerGame: 1,
    defaultWinBy: 1,
    defaultMaximumPoints: 99,
    defaultMatchDurationMinutes: 90,
    defaultRestMinutes: 120,
    defaultPointsForWin: 3,
    defaultPointsForDraw: 1,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'POINT_DIFFERENCE',
    suggestedCategories: ['Open 11v11', '7v7 League', '5v5 Futsal', 'U-19 Boys'],
    validatorNote:
      'Python Football supports 90m regulation, draws in Round Robin/Group/Swiss, and extra time + penalties in knockouts.',
  },
  Cricket: {
    sportName: 'Cricket',
    usesPointsPerGame: false,
    defaultMatchFormat: 'BEST_OF_1',
    defaultPointsPerGame: 1,
    defaultWinBy: 1,
    defaultMaximumPoints: 999,
    defaultMatchDurationMinutes: 210,
    defaultRestMinutes: 180,
    defaultPointsForWin: 2,
    defaultPointsForDraw: 1,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'POINT_DIFFERENCE',
    suggestedCategories: ['T20 Open', '10-Over Tape Ball', 'Corporate Cup'],
    validatorNote:
      'Python Cricket defaults to T20 (20.0 overs, max 10 wickets) and supports Super Over tie-breaks when draws are disallowed.',
  },
  Tennis: {
    sportName: 'Tennis',
    usesPointsPerGame: true,
    defaultMatchFormat: 'BEST_OF_3',
    defaultPointsPerGame: 6,
    defaultWinBy: 2,
    defaultMaximumPoints: 7,
    defaultMatchDurationMinutes: 120,
    defaultRestMinutes: 60,
    defaultPointsForWin: 1,
    defaultPointsForDraw: 0,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'GAME_DIFFERENCE',
    suggestedCategories: ["Men's Singles", "Women's Singles", 'Open Doubles'],
    validatorNote:
      'Python Tennis validates 6-game sets (win by 2 or 7-6 tie-break) with default Best of 3 sets (sets_to_win=2).',
  },
  'Table Tennis': {
    sportName: 'Table Tennis',
    usesPointsPerGame: true,
    defaultMatchFormat: 'BEST_OF_5',
    defaultPointsPerGame: 11,
    defaultWinBy: 2,
    defaultMaximumPoints: 99,
    defaultMatchDurationMinutes: 45,
    defaultRestMinutes: 30,
    defaultPointsForWin: 1,
    defaultPointsForDraw: 0,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'GAME_DIFFERENCE',
    suggestedCategories: ['Open Singles', 'Corporate Doubles', 'U-21 Singles'],
    validatorNote:
      'Python TableTennis validates 11-point games with win-by-2 uncapped deuce and Best of 5 (games_to_win=3) by default.',
  },
  Basketball: {
    sportName: 'Basketball',
    usesPointsPerGame: false,
    defaultMatchFormat: 'BEST_OF_1',
    defaultPointsPerGame: 1,
    defaultWinBy: 1,
    defaultMaximumPoints: 250,
    defaultMatchDurationMinutes: 80,
    defaultRestMinutes: 120,
    defaultPointsForWin: 2,
    defaultPointsForDraw: 0,
    defaultPointsForLoss: 1,
    defaultTieBreak: 'POINT_DIFFERENCE',
    suggestedCategories: ['5v5 Varsity', '3x3 Streetball', 'Open Men'],
    validatorNote:
      'Python Basketball models 4x10m quarters and strictly disallows ties (overtime periods required until a winner emerges).',
  },
  Hockey: {
    sportName: 'Hockey',
    usesPointsPerGame: false,
    defaultMatchFormat: 'BEST_OF_1',
    defaultPointsPerGame: 1,
    defaultWinBy: 1,
    defaultMaximumPoints: 99,
    defaultMatchDurationMinutes: 90,
    defaultRestMinutes: 90,
    defaultPointsForWin: 3,
    defaultPointsForDraw: 1,
    defaultPointsForLoss: 0,
    defaultTieBreak: 'POINT_DIFFERENCE',
    suggestedCategories: ['Field Hockey Open', 'Ice Hockey Division A', 'U-21 Mixed'],
    validatorNote:
      'Python Hockey models 4x15m periods, allows regulation draws in league/group/Swiss, and supports overtime + shootouts.',
  },
};

export function buildDefaultRulesForSelection(
  sportName: SportName,
  format: TournamentFormat,
): TournamentRules {
  const profile = SPORT_RULE_PROFILES[sportName];
  return {
    format,
    matchFormat: profile.defaultMatchFormat,
    pointsPerGame: profile.defaultPointsPerGame,
    winBy: profile.defaultWinBy,
    maximumPoints: profile.defaultMaximumPoints,
    seedingMethod: 'RANKING',
    byePolicy: 'HIGHEST_SEEDS',
    restMinutes: profile.defaultRestMinutes,
    matchDurationMinutes: profile.defaultMatchDurationMinutes,
    tieBreakMethod: format === 'SWISS' ? 'BUCHHOLZ' : profile.defaultTieBreak,
    numberOfGroups: format === 'GROUP_KNOCKOUT' ? 2 : 0,
    qualifiersPerGroup: format === 'GROUP_KNOCKOUT' ? 2 : 0,
    swissRounds: format === 'SWISS' ? 3 : 0,
    allowGrandFinalReset: format === 'DOUBLE_ELIMINATION',
    pointsForWin: profile.defaultPointsForWin,
    pointsForDraw: profile.defaultPointsForDraw,
    pointsForLoss: profile.defaultPointsForLoss,
    customRules: {},
  };
}
