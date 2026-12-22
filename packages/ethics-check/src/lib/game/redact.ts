import { redactGameForSlot } from '#lib/core/redact.js';
import type { GameRecord } from './types';

export function redactGameForApi(game: GameRecord, forSlot: number | null): GameRecord {
    return redactGameForSlot(game, forSlot);
}
