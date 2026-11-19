import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { runEconomy } from '#lib/game/simulation/economy/economy.js';
import { stepShields } from '#lib/game/simulation/combat/damage.js';
import { sortedIds } from '#lib/game/simulation/entityHelpers.js';
import { stepProjectiles } from '#lib/game/simulation/combat/projectiles.js';
import { buildSpatialHash } from '#lib/game/simulation/spatialHash.js';
import { stepStructureCombat } from '#lib/game/simulation/combat/structures.js';
import { stepUnit } from '#lib/game/simulation/units/units.js';

export function simulateTick(state: WarfrontState): void {
    if (state.phase === 'countdown') {
        state.countdownTicksRemaining--;
        if (state.countdownTicksRemaining <= 0) {
            state.phase = 'playing';
        }
        state.tick++;
        return;
    }

    if (state.phase !== 'playing') {
        state.tick++;
        return;
    }

    const dtSec = (WARFRONT_CONSTANTS.TICK_MS / 1000) * state.gameplaySettings.gameSpeed;
    let hash = buildSpatialHash(state);

    // Deterministic order: sorted ids everywhere.
    for (const id of sortedIds(state.units)) {
        const unit = state.units[id];
        if (unit) stepUnit(state, unit, hash, dtSec);
    }

    // Rebuild after movement so structure combat / projectiles see current positions.
    hash = buildSpatialHash(state);

    for (const id of sortedIds(state.structures)) {
        const structure = state.structures[id];
        if (structure) stepStructureCombat(state, structure, hash, dtSec);
    }

    stepProjectiles(state, hash);
    runEconomy(state, dtSec);
    stepShields(state, dtSec);

    state.tracers = state.tracers.filter(t => --t.ticksRemaining > 0);
    state.explosions = state.explosions.filter(e => --e.ticksRemaining > 0);

    state.tick++;
}
