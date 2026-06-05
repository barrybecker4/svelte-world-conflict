import type { GameRecord } from '../types';

/** Strip legacy fields so the next save writes a smaller blob. */
export function normalizeGameRecord(game: GameRecord): GameRecord {
    const legacy = game as GameRecord & { activity?: unknown };
    if ('activity' in legacy) {
        delete legacy.activity;
    }
    return game;
}
