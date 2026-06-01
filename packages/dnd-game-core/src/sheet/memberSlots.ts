import type { GameRecord } from '../types';

export function memberSlotsFromSheets(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}
