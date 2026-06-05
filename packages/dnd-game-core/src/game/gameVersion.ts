import type { GameRecord } from '../types';

/** `lastUpdateAt` before this save — pass as `expectedLastUpdateAt` to optimistic storage. */
export function expectedVersionForSave(game: GameRecord): number | undefined {
    return game.lastUpdateAt;
}

/** Bump `lastUpdateAt` for the outgoing record; returns the version to pass as expected. */
export function bumpLastUpdateAt(game: GameRecord): number | undefined {
    const expected = game.lastUpdateAt;
    game.lastUpdateAt = Date.now();
    return expected;
}
