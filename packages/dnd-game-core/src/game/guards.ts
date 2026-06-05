import type { GameRecord } from '../types';

export function isDndGameRecord(record: unknown): record is GameRecord {
    if (!record || typeof record !== 'object') return false;
    const r = record as GameRecord;
    return typeof r.gameId === 'string' && r.gameId.startsWith('dnd-') && r.dnd != null;
}
