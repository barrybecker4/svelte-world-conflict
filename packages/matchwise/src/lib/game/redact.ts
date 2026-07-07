import type { GameRecord } from './types';

export function redactGameForApi(game: GameRecord, _forSlot: number | null): GameRecord {
    return game;
}
