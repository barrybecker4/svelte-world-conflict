import { createClientStorage, type GameConfiguration } from 'multiplayer-framework/shared';
import {
    resolveCreateGameOptions,
    type ResolvedCreateGameOptions
} from '#lib/game/gameOptions.js';

const storage = createClientStorage({ prefix: 'sudoku_race_' });

export type SudokuGameConfiguration = ResolvedCreateGameOptions;

/** Last create-game options, validated/clamped (defaults when nothing stored). */
export function loadGameConfiguration(): SudokuGameConfiguration {
    const stored = storage.loadGameConfiguration();
    return resolveCreateGameOptions((stored ?? {}) as Parameters<typeof resolveCreateGameOptions>[0]);
}

export function saveGameConfiguration(config: SudokuGameConfiguration): void {
    storage.saveGameConfiguration(config as unknown as GameConfiguration);
}
