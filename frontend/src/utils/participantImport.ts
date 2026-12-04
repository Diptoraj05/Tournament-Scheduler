import type { Participant, PlayerParticipant, TeamParticipant } from '../types/tournament';

export interface ImportRowError {
  row: number;
  message: string;
}

export interface ParticipantImportResult {
  valid: Participant[];
  errors: ImportRowError[];
  formatDetected: 'json' | 'csv' | 'unknown';
}

function validateAndNormalizeRawEntry(
  raw: Record<string, unknown>,
  rowNumber: number,
  existingIds: Set<number>,
  batchIds: Set<number>,
): { participant?: Participant; error?: ImportRowError } {
  const rawId = Number(raw.id);
  if (!Number.isInteger(rawId) || rawId <= 0) {
    return { error: { row: rowNumber, message: `Invalid participant ID "${String(raw.id ?? '')}" (must be a positive integer).` } };
  }

  if (existingIds.has(rawId)) {
    return { error: { row: rowNumber, message: `Duplicate ID #${rawId}: already exists in tournament.` } };
  }

  if (batchIds.has(rawId)) {
    return { error: { row: rowNumber, message: `Duplicate ID #${rawId}: appears multiple times in import.` } };
  }

  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name) {
    return { error: { row: rowNumber, message: `ID #${rawId}: name is required.` } };
  }

  const rawType = typeof raw.type === 'string' ? raw.type.trim().toUpperCase() : 'PLAYER';
  if (rawType !== 'PLAYER' && rawType !== 'TEAM') {
    return { error: { row: rowNumber, message: `ID #${rawId}: invalid type "${rawType}" (expected PLAYER or TEAM).` } };
  }

  if (rawType === 'PLAYER') {
    const ranking = raw.ranking !== undefined && raw.ranking !== '' ? Number(raw.ranking) : 0;
    const rating = raw.rating !== undefined && raw.rating !== '' ? Number(raw.rating) : 0;
    if (!Number.isInteger(ranking) || ranking < 0) {
      return { error: { row: rowNumber, message: `ID #${rawId}: player ranking must be a non-negative integer.` } };
    }
    if (!Number.isFinite(rating) || rating < 0) {
      return { error: { row: rowNumber, message: `ID #${rawId}: player rating must be a non-negative number.` } };
    }

    const player: PlayerParticipant = {
      id: rawId,
      name,
      type: 'PLAYER',
      ranking,
      rating,
      rankingValue: ranking,
    };
    batchIds.add(rawId);
    return { participant: player };
  }

  // TEAM
  let memberIds: number[] = [];
  const rawMembers = raw.memberIds ?? raw.member_ids;
  if (Array.isArray(rawMembers)) {
    memberIds = rawMembers
      .map((m) => Number(m))
      .filter((m) => Number.isInteger(m) && m > 0);
  } else if (typeof rawMembers === 'string' && rawMembers.trim().length > 0) {
    memberIds = rawMembers
      .split(/[;|,\s]+/)
      .map((token) => Number(token.trim()))
      .filter((m) => Number.isInteger(m) && m > 0);
  }

  const team: TeamParticipant = {
    id: rawId,
    name,
    type: 'TEAM',
    memberIds,
    // Strictly mirrors C++ Team::getRankingValue() and Python Team.get_ranking_value()
    rankingValue: 0,
  };
  batchIds.add(rawId);
  return { participant: team };
}

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses either JSON (array or { participants: [...] }) or CSV
 * (`id,name,type,ranking,rating,memberIds`) with validation and duplicate detection.
 */
export function parseParticipantsImport(
  rawText: string,
  existingIds: Set<number>,
): ParticipantImportResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return {
      valid: [],
      errors: [{ row: 0, message: 'Import payload is empty.' }],
      formatDetected: 'unknown',
    };
  }

  const batchIds = new Set<number>();
  const valid: Participant[] = [];
  const errors: ImportRowError[] = [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const list = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' &&
            parsed !== null &&
            'participants' in parsed &&
            Array.isArray((parsed as { participants: unknown[] }).participants)
          ? (parsed as { participants: unknown[] }).participants
          : null;

      if (!list) {
        return {
          valid: [],
          errors: [{ row: 0, message: 'JSON must be an array of participants or { "participants": [...] }.' }],
          formatDetected: 'json',
        };
      }

      list.forEach((item, index) => {
        if (typeof item !== 'object' || item === null) {
          errors.push({ row: index + 1, message: 'Entry must be a JSON object.' });
          return;
        }
        const res = validateAndNormalizeRawEntry(
          item as Record<string, unknown>,
          index + 1,
          existingIds,
          batchIds,
        );
        if (res.participant) valid.push(res.participant);
        if (res.error) errors.push(res.error);
      });

      return { valid, errors, formatDetected: 'json' };
    } catch (err) {
      return {
        valid: [],
        errors: [
          {
            row: 0,
            message: err instanceof Error ? `Invalid JSON: ${err.message}` : 'Invalid JSON syntax.',
          },
        ],
        formatDetected: 'json',
      };
    }
  }

  // CSV mode
  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return {
      valid: [],
      errors: [{ row: 0, message: 'CSV input contains no rows.' }],
      formatDetected: 'csv',
    };
  }

  const firstCells = parseCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.includes('id') && firstCells.includes('name');
  const headers = hasHeader
    ? firstCells
    : ['id', 'name', 'type', 'ranking', 'rating', 'memberids'];
  const startIdx = hasHeader ? 1 : 0;

  if (hasHeader && lines.length === 1) {
    return {
      valid: [],
      errors: [{ row: 1, message: 'CSV contains only a header row and no participant records.' }],
      formatDetected: 'csv',
    };
  }

  for (let i = startIdx; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i]);
    const rowObj: Record<string, unknown> = {};
    headers.forEach((header, colIdx) => {
      if (colIdx < cells.length) {
        if (header === 'memberids' || header === 'member_ids') {
          rowObj.memberIds = cells[colIdx];
        } else {
          rowObj[header] = cells[colIdx];
        }
      }
    });

    const res = validateAndNormalizeRawEntry(rowObj, i + 1, existingIds, batchIds);
    if (res.participant) valid.push(res.participant);
    if (res.error) errors.push(res.error);
  }

  return { valid, errors, formatDetected: 'csv' };
}
