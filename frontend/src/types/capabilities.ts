import type { ByePolicy, SeedingMethod, TieBreakMethod, TournamentFormat } from './enums';
import type { SportConfiguration } from './sports';

export type EngineOrigin = 'cpp-native' | 'python-cli' | 'both-cpp-and-python';

export interface FormatCapability {
  format: TournamentFormat;
  label: string;
  description: string;
  mainBranchSupport: 'complete' | 'partial' | 'enum-only';
  phase8Support: 'complete' | 'partial' | 'enum-only';
  authoritativeEngine: EngineOrigin;
  pythonCliSupported: boolean;
  supportsDraws: boolean;
  supportsIncrementalRounds: boolean;
  caveats: string[];
}

export interface SeedingCapability {
  method: SeedingMethod;
  label: string;
  backendImplemented: boolean;
  note: string;
}

export interface ByePolicyCapability {
  policy: ByePolicy;
  label: string;
  backendImplemented: boolean;
  note: string;
}

export const SPORT_CAPABILITIES: SportConfiguration[] = [
  {
    sportName: 'Badminton',
    defaultMatchDurationMinutes: 45,
    defaultRestMinutes: 30,
    allowsDrawsByNature: false,
    cppNativeSupport: true,
    pythonEngineSupport: true,
    rulesSummary: 'Best of 3 games, first to 21 pts (win by 2, sudden-death cap at 30).',
    scoreContractSummary: '{ games: [{ score1, score2 }] }',
  },
  {
    sportName: 'Football',
    defaultMatchDurationMinutes: 90,
    defaultRestMinutes: 120,
    allowsDrawsByNature: true,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: '90m regulation; draws allowed in league/group/Swiss; extra time & penalties for knockouts.',
    scoreContractSummary: '{ goals1, goals2, extra_time?, penalties? }',
  },
  {
    sportName: 'Cricket',
    defaultMatchDurationMinutes: 210,
    defaultRestMinutes: 180,
    allowsDrawsByNature: true,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: 'Limited overs (T20 default, max 10 wickets); Super Over tie-break for knockouts.',
    scoreContractSummary: '{ innings1: { runs, wickets, overs }, innings2: { ... }, super_over? }',
  },
  {
    sportName: 'Tennis',
    defaultMatchDurationMinutes: 120,
    defaultRestMinutes: 60,
    allowsDrawsByNature: false,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: 'Best of 3 sets, 6 games win-by-2 or 7-6 tie-break.',
    scoreContractSummary: '{ sets: [{ g1, g2 }] }',
  },
  {
    sportName: 'Table Tennis',
    defaultMatchDurationMinutes: 45,
    defaultRestMinutes: 30,
    allowsDrawsByNature: false,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: 'Best of 5 games (first to 3), 11 points win-by-2 with uncapped deuce.',
    scoreContractSummary: '{ games: [{ s1, s2 }] }',
  },
  {
    sportName: 'Basketball',
    defaultMatchDurationMinutes: 80,
    defaultRestMinutes: 120,
    allowsDrawsByNature: false,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: '4x10m quarters + halftime/timeouts; draws disallowed (overtime required).',
    scoreContractSummary: '{ points1, points2 } or { quarters, overtimes? }',
  },
  {
    sportName: 'Hockey',
    defaultMatchDurationMinutes: 90,
    defaultRestMinutes: 90,
    allowsDrawsByNature: true,
    cppNativeSupport: false,
    pythonEngineSupport: true,
    rulesSummary: '4x15m periods; draws allowed in league/group/Swiss; overtime & shootout for knockouts.',
    scoreContractSummary: '{ goals1, goals2, overtime?, shootout? }',
  },
];

export const FORMAT_CAPABILITIES: FormatCapability[] = [
  {
    format: 'SINGLE_ELIMINATION',
    label: 'Single Elimination',
    description: 'Standard power-of-two knockout bracket with automatic BYE advancement and winner propagation.',
    mainBranchSupport: 'complete',
    phase8Support: 'complete',
    authoritativeEngine: 'cpp-native',
    pythonCliSupported: false,
    supportsDraws: false,
    supportsIncrementalRounds: false,
    caveats: [
      'Implemented natively in C++ TournamentEngine; python_engine/cli.py rejects generate & standings with UNSUPPORTED_FORMAT.',
      'Requires a C++ JSON bridge or Python handler before live HTTP execution.',
    ],
  },
  {
    format: 'ROUND_ROBIN',
    label: 'Round Robin',
    description: 'Circle-method all-play-all schedule with configurable tie-breakers and odd-count BYEs.',
    mainBranchSupport: 'complete',
    phase8Support: 'complete',
    authoritativeEngine: 'cpp-native',
    pythonCliSupported: false,
    supportsDraws: true,
    supportsIncrementalRounds: false,
    caveats: [
      'Implemented natively in C++ TournamentEngine; python_engine/cli.py only sorts pre-supplied Round Robin standings.',
      'C++ recordRoundRobinResult rejects tied games even for Football/Hockey.',
    ],
  },
  {
    format: 'GROUP_KNOCKOUT',
    label: 'Group Stage + Knockout',
    description: 'Snake-seeded Round Robin groups feeding top qualifiers into a cross-seeded Single Elimination bracket.',
    mainBranchSupport: 'partial',
    phase8Support: 'complete',
    authoritativeEngine: 'both-cpp-and-python',
    pythonCliSupported: true,
    supportsDraws: true,
    supportsIncrementalRounds: true,
    caveats: [
      'main branch only implements generateGroups (requiring equal division).',
      'phase-8 completes full group fixtures, draws, tie-breakers, and knockout advancement in both C++ and Python CLI.',
    ],
  },
  {
    format: 'DOUBLE_ELIMINATION',
    label: 'Double Elimination',
    description: 'Winners Bracket, Losers Bracket with rematch-avoidance inversion, Grand Final, and optional Reset Final.',
    mainBranchSupport: 'enum-only',
    phase8Support: 'complete',
    authoritativeEngine: 'python-cli',
    pythonCliSupported: true,
    supportsDraws: false,
    supportsIncrementalRounds: false,
    caveats: [
      'Implemented in python_engine/formats/double_elimination.py and delegated by C++ via PythonEngineBridge (Windows only).',
    ],
  },
  {
    format: 'SWISS',
    label: 'Swiss System',
    description: 'Round-by-round score-group pairing with rematch avoidance, BYE tracking, Buchholz & Sonneborn-Berger.',
    mainBranchSupport: 'enum-only',
    phase8Support: 'complete',
    authoritativeEngine: 'python-cli',
    pythonCliSupported: true,
    supportsDraws: true,
    supportsIncrementalRounds: true,
    caveats: [
      'Implemented in python_engine/formats/swiss.py and delegated by C++ via PythonEngineBridge (Windows only).',
      'Generates Round 1 initially; subsequent rounds require generate-next-round after all prior matches complete.',
    ],
  },
];

export const SEEDING_CAPABILITIES: SeedingCapability[] = [
  {
    method: 'RANKING',
    label: 'Ranking (Ascending)',
    backendImplemented: true,
    note: 'Implemented in both C++ seedParticipants() and Python BaseFormat.seed_participants().',
  },
  {
    method: 'MANUAL',
    label: 'Manual Seed Order',
    backendImplemented: false,
    note: 'Enum exists in backend, but backend always sorts by rankingValue. Client can pre-assign rankingValues as a workaround.',
  },
  {
    method: 'RANDOM',
    label: 'Random Draw',
    backendImplemented: false,
    note: 'Enum exists in backend, but backend ignores it and sorts by rankingValue.',
  },
  {
    method: 'HYBRID',
    label: 'Hybrid Seeding',
    backendImplemented: false,
    note: 'Enum exists in backend, not yet implemented in C++ or Python engines.',
  },
];

export const BYE_POLICY_CAPABILITIES: ByePolicyCapability[] = [
  {
    policy: 'HIGHEST_SEEDS',
    label: 'Highest Seeds Receive BYEs',
    backendImplemented: true,
    note: 'Default knockout behavior in both C++ and Python (Swiss R1 gives BYE to lowest seed).',
  },
  {
    policy: 'RANDOM',
    label: 'Random BYE Allocation',
    backendImplemented: false,
    note: 'Enum exists in TournamentRules, not yet implemented in C++ or Python engines.',
  },
  {
    policy: 'BALANCED',
    label: 'Balanced BYE Allocation',
    backendImplemented: false,
    note: 'Enum exists in TournamentRules, not yet implemented in C++ or Python engines.',
  },
];

export const TIE_BREAK_LABELS: Record<TieBreakMethod, { label: string; pythonOnly?: boolean }> = {
  HEAD_TO_HEAD: { label: 'Head-to-Head' },
  GAME_DIFFERENCE: { label: 'Game / Set Difference' },
  POINT_DIFFERENCE: { label: 'Point / Goal Difference' },
  TOTAL_POINTS: { label: 'Total Points Scored' },
  BUCHHOLZ: { label: 'Buchholz Score (Swiss)', pythonOnly: true },
  SONNEBORN_BERGER: { label: 'Sonneborn-Berger (Swiss)', pythonOnly: true },
};
