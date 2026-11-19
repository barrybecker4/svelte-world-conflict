import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { findRandomSafePosition } from '#lib/game/planets/generatePlanets.js';
import { getStateRng, persistRngState } from '#lib/game/ai/stateRng.js';

export function hyperspacePhaseProgress(ship: ShipState): number {
    if (ship.hyperspacePhase === null) return 0;
    const total =
        ship.hyperspacePhase === 'out'
            ? SPACE_WAR_CONSTANTS.HYPERSPACE_OUT_TICKS
            : SPACE_WAR_CONSTANTS.HYPERSPACE_IN_TICKS;
    const elapsed = total - ship.hyperspaceTicksRemaining;
    return Math.min(1, Math.max(0, elapsed / total));
}

export function startHyperspace(state: SpaceWarState, ship: ShipState): void {
    if (ship.hyperspacePhase !== null) return;
    if (ship.weaponEnergy < SPACE_WAR_CONSTANTS.HYPERSPACE_ENERGY_COST) return;

    ship.weaponEnergy -= SPACE_WAR_CONSTANTS.HYPERSPACE_ENERGY_COST;
    ship.hyperspaceOriginX = ship.x;
    ship.hyperspaceOriginY = ship.y;
    ship.hyperspaceOriginAngle = ship.angle;
    ship.hyperspacePhase = 'out';
    ship.hyperspaceTicksRemaining = SPACE_WAR_CONSTANTS.HYPERSPACE_OUT_TICKS;
    ship.isCloaked = false;
    ship.vx = 0;
    ship.vy = 0;
}

export function updateHyperspace(state: SpaceWarState, ship: ShipState): void {
    if (ship.hyperspacePhase === null) return;

    ship.hyperspaceTicksRemaining--;
    if (ship.hyperspaceTicksRemaining > 0) return;

    if (ship.hyperspacePhase === 'out') {
        const rng = getStateRng(state);
        const pos = findRandomSafePosition(state.planets, state.worldWidth, state.worldHeight, rng);
        persistRngState(state, rng);
        ship.x = pos.x;
        ship.y = pos.y;
        ship.hyperspacePhase = 'in';
        ship.hyperspaceTicksRemaining = SPACE_WAR_CONSTANTS.HYPERSPACE_IN_TICKS;
    } else {
        ship.hyperspacePhase = null;
        ship.hyperspaceTicksRemaining = 0;
        ship.hyperspaceOriginX = null;
        ship.hyperspaceOriginY = null;
        ship.hyperspaceOriginAngle = null;
    }
}

export function updateCloak(state: SpaceWarState, ship: ShipState): void {
    if (!ship.control.cloak) {
        ship.isCloaked = false;
        return;
    }

    const ticksPerCost = Math.round(SPACE_WAR_CONSTANTS.TICK_RATE_HZ / SPACE_WAR_CONSTANTS.CLOAK_ENERGY_PER_SEC);
    const ticksSince = state.tick - ship.lastCloakEnergyTick;
    if (ticksSince < ticksPerCost) {
        ship.isCloaked = true;
        return;
    }

    if (ship.shieldEnergy < 1) {
        ship.isCloaked = false;
        return;
    }

    ship.shieldEnergy -= 1;
    ship.lastCloakEnergyTick = state.tick;
    ship.isCloaked = true;
}
