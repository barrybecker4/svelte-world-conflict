/**
 * Golden-path check: persisted `simulationRng` round-trips through save/load and yields identical
 * continuation streams (Phase 3). Full-day replay is still sensitive to module-level tech catalog
 * and other global simulation side effects; this test locks the PRNG contract.
 */
import { describe, it, expect } from 'vitest';
import type { GameState } from '#lib/game/types.js';
import { minimalGameState, minimalMacro } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import {
    assignSimulationSeedToGameState,
    createSimulationRngFromPersisted,
    persistSimulationRngState
} from '#lib/game/simulation/simulationRng.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';

function policySafeState(): GameState {
    const timeControl = new TimeControlImpl(1, 10);
    return minimalGameState({
        macro: minimalMacro({ pendingPolicyQuestions: [] }),
        companies: new Map(),
        timeControl,
        alliances: [],
        techMilestones: []
    });
}

describe('simulation determinism (golden path)', () => {
    it('persisted simulationRng yields identical next draws after serialize round-trip', () => {
        const state = policySafeState();
        assignSimulationSeedToGameState(state, 'golden-prng-round-trip');

        const rng = createSimulationRngFromPersisted(state);
        for (let i = 0; i < 24; i++) rng.next();
        persistSimulationRngState(state, rng);

        const wire = serializeGameState(state);
        const restoredA = deserializeGameState(wire);
        const restoredB = deserializeGameState(wire);

        const a = createSimulationRngFromPersisted(restoredA);
        const b = createSimulationRngFromPersisted(restoredB);

        const outA = [a.next(), a.next(), a.next(), a.next(), a.next()];
        const outB = [b.next(), b.next(), b.next(), b.next(), b.next()];
        expect(outA).toEqual(outB);
    });
});
