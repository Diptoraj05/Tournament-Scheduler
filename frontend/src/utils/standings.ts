import type { TieBreakMethod } from '../types/enums';
import type { Round, Standing, Tournament, TournamentRules } from '../types/tournament';
import { createEmptyStanding, isMatchBye } from './fixturePreview';

export function sortStandingsList(standings: Standing[], tieBreak: TieBreakMethod): Standing[] {
  const list = standings.map((s) => ({
    ...s,
    headToHeadWins: { ...s.headToHeadWins },
    opponentsPlayed: [...s.opponentsPlayed],
  }));

  list.sort((a, b) => {
    if (a.points !== b.points) return b.points - a.points;
    return a.participantId - b.participantId;
  });

  let start = 0;
  while (start < list.length) {
    let end = start + 1;
    while (end < list.length && list[end].points === list[start].points) {
      end++;
    }
    if (end - start <= 1) {
      start = end;
      continue;
    }

    const tied = list.slice(start, end);
    if (tieBreak === 'HEAD_TO_HEAD') {
      const h2hScores = new Map<number, number>();
      for (const p of tied) {
        let wins = 0;
        for (const opp of tied) {
          if (opp.participantId === p.participantId) continue;
          if ((p.headToHeadWins[String(opp.participantId)] ?? 0) > 0) wins++;
        }
        h2hScores.set(p.participantId, wins);
      }
      tied.sort((a, b) => {
        const diff = (h2hScores.get(b.participantId) ?? 0) - (h2hScores.get(a.participantId) ?? 0);
        if (diff !== 0) return diff;
        if (b.gameDifference !== a.gameDifference) return b.gameDifference - a.gameDifference;
        if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
        return a.participantId - b.participantId;
      });
    } else if (tieBreak === 'GAME_DIFFERENCE') {
      tied.sort((a, b) => {
        if (b.gameDifference !== a.gameDifference) return b.gameDifference - a.gameDifference;
        if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
        return a.participantId - b.participantId;
      });
    } else if (tieBreak === 'POINT_DIFFERENCE') {
      tied.sort((a, b) => {
        if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
        if (b.gameDifference !== a.gameDifference) return b.gameDifference - a.gameDifference;
        return a.participantId - b.participantId;
      });
    } else if (tieBreak === 'TOTAL_POINTS') {
      tied.sort((a, b) => {
        if (b.pointsScored !== a.pointsScored) return b.pointsScored - a.pointsScored;
        if (b.gameDifference !== a.gameDifference) return b.gameDifference - a.gameDifference;
        return a.participantId - b.participantId;
      });
    } else if (tieBreak === 'BUCHHOLZ') {
      tied.sort((a, b) => {
        if (b.buchholzScore !== a.buchholzScore) return b.buchholzScore - a.buchholzScore;
        if (b.sonnebornBergerScore !== a.sonnebornBergerScore) {
          return b.sonnebornBergerScore - a.sonnebornBergerScore;
        }
        if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
        return a.participantId - b.participantId;
      });
    } else if (tieBreak === 'SONNEBORN_BERGER') {
      tied.sort((a, b) => {
        if (b.sonnebornBergerScore !== a.sonnebornBergerScore) {
          return b.sonnebornBergerScore - a.sonnebornBergerScore;
        }
        if (b.buchholzScore !== a.buchholzScore) return b.buchholzScore - a.buchholzScore;
        if (b.pointDifference !== a.pointDifference) return b.pointDifference - a.pointDifference;
        return a.participantId - b.participantId;
      });
    }

    for (let i = 0; i < tied.length; i++) {
      list[start + i] = tied[i];
    }
    start = end;
  }

  return list;
}

/**
 * Checks whether two adjacent standings rows remain tied on points AND all configured
 * tie-break criteria (ignoring only the deterministic participantId fallback).
 */
export function areStandingsTiedOnCriteria(
  a: Standing,
  b: Standing,
  tieBreak: TieBreakMethod,
  equalPointCluster: Standing[],
): boolean {
  if (a.points !== b.points) return false;

  switch (tieBreak) {
    case 'HEAD_TO_HEAD': {
      const h2hWins = (s: Standing) =>
        equalPointCluster.reduce(
          (cnt, opp) =>
            opp.participantId !== s.participantId &&
            (s.headToHeadWins[String(opp.participantId)] ?? 0) > 0
              ? cnt + 1
              : cnt,
          0,
        );
      return (
        h2hWins(a) === h2hWins(b) &&
        a.gameDifference === b.gameDifference &&
        a.pointDifference === b.pointDifference
      );
    }
    case 'GAME_DIFFERENCE':
      return a.gameDifference === b.gameDifference && a.pointDifference === b.pointDifference;
    case 'POINT_DIFFERENCE':
      return a.pointDifference === b.pointDifference && a.gameDifference === b.gameDifference;
    case 'TOTAL_POINTS':
      return a.pointsScored === b.pointsScored && a.gameDifference === b.gameDifference;
    case 'BUCHHOLZ':
      return (
        a.buchholzScore === b.buchholzScore &&
        a.sonnebornBergerScore === b.sonnebornBergerScore &&
        a.pointDifference === b.pointDifference
      );
    case 'SONNEBORN_BERGER':
      return (
        a.sonnebornBergerScore === b.sonnebornBergerScore &&
        a.buchholzScore === b.buchholzScore &&
        a.pointDifference === b.pointDifference
      );
  }
}

export interface RankedStandingRow {
  standing: Standing;
  rank: number;
  isTied: boolean;
}

/**
 * Sorts standings by `tieBreak` and assigns standard competition ranks (e.g. 1, 1, 3)
 * whenever adjacent rows are completely tied on points + tie-break metrics.
 */
export function assignStandingsRanks(
  standings: Standing[],
  tieBreak: TieBreakMethod,
): RankedStandingRow[] {
  const sorted = sortStandingsList(standings, tieBreak);
  if (sorted.length === 0) return [];

  const result: RankedStandingRow[] = [];
  let i = 0;
  while (i < sorted.length) {
    const clusterPoints = sorted[i].points;
    const equalPointCluster = sorted.filter((s) => s.points === clusterPoints);

    // Find sub-run of rows that are completely tied with sorted[i]
    let j = i + 1;
    while (
      j < sorted.length &&
      areStandingsTiedOnCriteria(sorted[i], sorted[j], tieBreak, equalPointCluster)
    ) {
      j++;
    }
    const tiedCount = j - i;
    const rank = i + 1;
    for (let k = i; k < j; k++) {
      result.push({
        standing: sorted[k],
        rank,
        isTied: tiedCount > 1,
      });
    }
    i = j;
  }

  return result;
}

function extractGameCountsFromMatch(
  winnerId: number,
  p1Id: number,
  p2Id: number,
  isDraw: boolean,
  scoreData: Record<string, unknown>,
): { g1: number; g2: number } {
  const d1 = scoreData.p1_games ?? scoreData.p1_sets;
  const d2 = scoreData.p2_games ?? scoreData.p2_sets;
  if (typeof d1 === 'number' && typeof d2 === 'number') {
    return { g1: d1, g2: d2 };
  }
  if (Array.isArray(scoreData.games)) {
    let g1 = 0;
    let g2 = 0;
    for (const g of scoreData.games) {
      if (typeof g === 'object' && g !== null) {
        const obj = g as Record<string, unknown>;
        const s1 = Number(obj.score1 ?? obj.s1 ?? 0);
        const s2 = Number(obj.score2 ?? obj.s2 ?? 0);
        if (s1 > s2) g1++;
        else if (s2 > s1) g2++;
      }
    }
    if (g1 > 0 || g2 > 0) return { g1, g2 };
  }
  if (isDraw) return { g1: 0, g2: 0 };
  if (winnerId === p1Id) return { g1: 1, g2: 0 };
  if (winnerId === p2Id) return { g1: 0, g2: 1 };
  return { g1: 0, g2: 0 };
}

/**
 * Recomputes Round Robin or Group Stage standings from completed matches using current rules.
 */
export function recomputeStandingsFromRounds(
  participantIds: number[],
  rounds: Round[],
  rules: TournamentRules,
): Standing[] {
  const map = new Map<number, Standing>(participantIds.map((id) => [id, createEmptyStanding(id)]));

  for (const r of rounds) {
    for (const m of r.matches) {
      if (m.status !== 'COMPLETED' || isMatchBye(m)) continue;
      const p1Id = m.participant1Id;
      const p2Id = m.participant2Id;
      if (p1Id === -1 || p2Id === -1) continue;
      const s1 = map.get(p1Id);
      const s2 = map.get(p2Id);
      if (!s1 || !s2) continue;

      const isDraw = Boolean(m.scoreData?.is_draw) || m.winnerId === -1;
      const p1Score = Number(m.scoreData?.p1_score ?? 0);
      const p2Score = Number(m.scoreData?.p2_score ?? 0);
      const { g1, g2 } = extractGameCountsFromMatch(
        m.winnerId,
        p1Id,
        p2Id,
        isDraw,
        m.scoreData ?? {},
      );

      s1.matchesPlayed += 1;
      s2.matchesPlayed += 1;
      s1.gamesWon += g1;
      s1.gamesLost += g2;
      s2.gamesWon += g2;
      s2.gamesLost += g1;
      s1.pointsScored += p1Score;
      s1.pointsConceded += p2Score;
      s2.pointsScored += p2Score;
      s2.pointsConceded += p1Score;
      s1.gameDifference = s1.gamesWon - s1.gamesLost;
      s2.gameDifference = s2.gamesWon - s2.gamesLost;
      s1.pointDifference = s1.pointsScored - s1.pointsConceded;
      s2.pointDifference = s2.pointsScored - s2.pointsConceded;
      s1.opponentsPlayed.push(p2Id);
      s2.opponentsPlayed.push(p1Id);

      if (isDraw) {
        s1.draws += 1;
        s2.draws += 1;
        s1.points += rules.pointsForDraw;
        s2.points += rules.pointsForDraw;
      } else if (m.winnerId === p1Id) {
        s1.wins += 1;
        s2.losses += 1;
        s1.points += rules.pointsForWin;
        s2.points += rules.pointsForLoss;
        s1.headToHeadWins[String(p2Id)] = (s1.headToHeadWins[String(p2Id)] ?? 0) + 1;
      } else if (m.winnerId === p2Id) {
        s2.wins += 1;
        s1.losses += 1;
        s2.points += rules.pointsForWin;
        s1.points += rules.pointsForLoss;
        s2.headToHeadWins[String(p1Id)] = (s2.headToHeadWins[String(p1Id)] ?? 0) + 1;
      }
    }
  }

  return sortStandingsList(Array.from(map.values()), rules.tieBreakMethod);
}

/**
 * Mirrors python_engine/formats/swiss.py SwissSystem.update_standings():
 * - BYEs award pointsForWin and increment wins & byeCount (do NOT increment matchesPlayed).
 * - Buchholz = sum of opponents' tournament points.
 * - Sonneborn-Berger = sum of defeated opponents' points + 0.5 * drawn opponents' points.
 */
export function recomputeSwissStandings(tournament: Tournament): Standing[] {
  const map = new Map<number, Standing>(
    tournament.participants.map((p) => [p.id, createEmptyStanding(p.id)]),
  );

  const { pointsForWin, pointsForDraw, pointsForLoss, tieBreakMethod } = tournament.rules;

  for (const r of tournament.rounds) {
    for (const m of r.matches) {
      if (m.status !== 'COMPLETED') continue;

      if (isMatchBye(m)) {
        const s = map.get(m.winnerId);
        if (s) {
          s.wins += 1;
          s.byeCount += 1;
          s.points += pointsForWin;
        }
        continue;
      }

      const p1Id = m.participant1Id;
      const p2Id = m.participant2Id;
      const s1 = map.get(p1Id);
      const s2 = map.get(p2Id);
      if (!s1 || !s2) continue;

      const isDraw = Boolean(m.scoreData?.is_draw) || m.winnerId === -1;
      const p1Score = Number(m.scoreData?.p1_score ?? 0);
      const p2Score = Number(m.scoreData?.p2_score ?? 0);
      const { g1, g2 } = extractGameCountsFromMatch(
        m.winnerId,
        p1Id,
        p2Id,
        isDraw,
        m.scoreData ?? {},
      );

      s1.matchesPlayed += 1;
      s2.matchesPlayed += 1;
      s1.gamesWon += g1;
      s1.gamesLost += g2;
      s2.gamesWon += g2;
      s2.gamesLost += g1;
      s1.pointsScored += p1Score;
      s1.pointsConceded += p2Score;
      s2.pointsScored += p2Score;
      s2.pointsConceded += p1Score;
      s1.gameDifference = s1.gamesWon - s1.gamesLost;
      s2.gameDifference = s2.gamesWon - s2.gamesLost;
      s1.pointDifference = s1.pointsScored - s1.pointsConceded;
      s2.pointDifference = s2.pointsScored - s2.pointsConceded;
      s1.opponentsPlayed.push(p2Id);
      s2.opponentsPlayed.push(p1Id);

      if (isDraw) {
        s1.draws += 1;
        s2.draws += 1;
        s1.points += pointsForDraw;
        s2.points += pointsForDraw;
      } else if (m.winnerId === p1Id) {
        s1.wins += 1;
        s2.losses += 1;
        s1.points += pointsForWin;
        s2.points += pointsForLoss;
        s1.headToHeadWins[String(p2Id)] = (s1.headToHeadWins[String(p2Id)] ?? 0) + 1;
      } else if (m.winnerId === p2Id) {
        s2.wins += 1;
        s1.losses += 1;
        s2.points += pointsForWin;
        s1.points += pointsForLoss;
        s2.headToHeadWins[String(p1Id)] = (s2.headToHeadWins[String(p1Id)] ?? 0) + 1;
      }
    }
  }

  // Step 2: Buchholz & Sonneborn-Berger
  for (const [pid, s] of map.entries()) {
    let buchholz = 0;
    let sonneborn = 0;

    for (const oppId of s.opponentsPlayed) {
      const opp = map.get(oppId);
      if (!opp) continue;
      buchholz += opp.points;
      if ((s.headToHeadWins[String(oppId)] ?? 0) > 0) {
        sonneborn += opp.points;
      }
    }

    for (const r of tournament.rounds) {
      for (const m of r.matches) {
        if (m.status !== 'COMPLETED' || isMatchBye(m)) continue;
        const isDraw = Boolean(m.scoreData?.is_draw) || m.winnerId === -1;
        if (!isDraw) continue;
        if (m.participant1Id === pid || m.participant2Id === pid) {
          const oppId = m.participant1Id === pid ? m.participant2Id : m.participant1Id;
          const opp = map.get(oppId);
          if (opp) {
            sonneborn += 0.5 * opp.points;
          }
        }
      }
    }

    s.buchholzScore = buchholz;
    s.sonnebornBergerScore = sonneborn;
  }

  return sortStandingsList(Array.from(map.values()), tieBreakMethod);
}
