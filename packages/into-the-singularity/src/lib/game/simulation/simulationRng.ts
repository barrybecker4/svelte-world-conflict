/**
 * Persistent simulation RNG: one linear stream per game for reproducible rolls.
 */

import type { GameState } from '#lib/game/types.js';
import type { RNGState } from 'multiplayer-framework/shared';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

function fingerprintSimulationSeed(state: GameState): string {
    const start =
        state.config?.startDate instanceof Date
            ? state.config.startDate.toISOString()
            : String(state.config?.startDate ?? '');
    const companies = state.companies;
    const companyIds =
        companies instanceof Map
            ? [...companies.keys()]
            : companies && typeof companies === 'object'
              ? Object.keys(companies as Record<string, unknown>)
              : [];
    const ids = companyIds.sort().join(',');
    return `singularity-sim-compat|start=${start}|tick=${state.tickCount}|tc=${typeof state.tickCount}|companies=${ids}`;
}

/**
 * Seeds RNG for a newly created game (`gameId` is stable server-side identifier).
 */
export function assignSimulationSeedToGameState(state: GameState, gameId: string): void {
    const rng = new RandomNumberGenerator(`singularity-sim|${gameId}`);
    state.simulationRng = rng.getState();
}

export function ensureSimulationRngHydrated(state: GameState): RNGState {
    if (state.simulationRng) return state.simulationRng;
    const rng = new RandomNumberGenerator(fingerprintSimulationSeed(state));
    state.simulationRng = rng.getState();
    return state.simulationRng;
}

/** Restores RNG from persisted state or migrate-seeds legacy saves lacking `simulationRng`. */
export function createSimulationRngFromPersisted(state: GameState): RandomNumberGenerator {
    ensureSimulationRngHydrated(state);
    return RandomNumberGenerator.fromState(state.simulationRng!);
}

export function persistSimulationRngState(state: GameState, rng: RandomNumberGenerator): void {
    state.simulationRng = rng.getState();
}
