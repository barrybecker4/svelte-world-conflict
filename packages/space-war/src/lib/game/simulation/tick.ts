import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { findRandomSafePosition } from '#lib/game/planets/generatePlanets.js';
import { getStateRng, persistRngState } from '#lib/game/ai/stateRng.js';
import { consumeLastAttacker } from '#lib/game/simulation/collisions.js';
import { tryFirePhaser, tryFirePhoton } from '#lib/game/simulation/combat.js';
import { checkPhotonCollisions, resolveShipPlanetContact } from '#lib/game/simulation/collisions.js';
import { updateCloak, startHyperspace, updateHyperspace } from '#lib/game/simulation/hyperspace.js';
import { applyGravityToPhoton, integratePhoton } from '#lib/game/simulation/photonPhysics.js';
import {
    applyShipRotation,
    applyShipThrust,
    integrateShipMotion,
    migrateSpaceWarState,
    rechargeShipEnergy,
    shiftShipEnergyCapacity
} from '#lib/game/simulation/shipPhysics.js';
import { checkWinCondition } from '#lib/game/simulation/winCondition.js';

export function simulateTick(state: SpaceWarState, nowMs?: number): void {
    migrateSpaceWarState(state);

    if (state.phase === 'countdown') {
        if (nowMs !== undefined) {
            if (state.countdownStartAt === undefined) {
                state.countdownStartAt = nowMs;
            }
            const elapsedMs = nowMs - state.countdownStartAt;
            const countdownDurationMs = SPACE_WAR_CONSTANTS.COUNTDOWN_SECONDS * 1000;
            const ticksRemaining = Math.max(
                0,
                Math.ceil((countdownDurationMs - elapsedMs) / SPACE_WAR_CONSTANTS.TICK_MS)
            );
            state.countdownTicksRemaining = ticksRemaining;
        } else {
            state.countdownTicksRemaining--;
        }
        
        if (state.countdownTicksRemaining <= 0) {
            state.phase = 'playing';
            if (nowMs !== undefined) {
                state.matchStartAt = nowMs;
            }
        }
        state.tick++;
        return;
    }

    if (state.phase !== 'playing') {
        state.tick++;
        return;
    }

    if (nowMs !== undefined && state.matchStartAt !== undefined) {
        const elapsedMs = nowMs - state.matchStartAt;
        const matchDurationMs = state.gameplaySettings.matchMinutes * 60 * 1000;
        const ticksRemaining = Math.max(
            0,
            Math.ceil((matchDurationMs - elapsedMs) / SPACE_WAR_CONSTANTS.TICK_MS)
        );
        state.matchTicksRemaining = ticksRemaining;
    } else {
        state.matchTicksRemaining--;
    }

    if (state.matchTicksRemaining <= 0) {
        checkWinCondition(state);
        state.tick++;
        return;
    }

    for (const ship of Object.values(state.ships)) {
        processShipRespawn(state, ship);
    }

    for (const ship of Object.values(state.ships)) {
        if (!ship.alive || ship.respawnTicksRemaining > 0) continue;

        if (ship.hyperspacePending) {
            startHyperspace(state, ship);
            ship.hyperspacePending = false;
        }

        if (ship.hyperspacePhase !== null) {
            updateHyperspace(state, ship);
            continue;
        }

        updateCloak(state, ship);

        applyShipRotation(ship);

        if (ship.firePhaserPending) {
            tryFirePhaser(state, ship);
            ship.firePhaserPending = false;
        }
        if (ship.firePhotonPending) {
            tryFirePhoton(state, ship);
            ship.firePhotonPending = false;
        }

        applyShipThrust(ship, state);
        integrateShipMotion(
            ship,
            state.planets,
            state.gameplaySettings.gravityMultiplier,
            state.worldWidth,
            state.worldHeight
        );
        resolveShipPlanetContact(state, ship);
        rechargeShipEnergy(ship);
        shiftShipEnergyCapacity(ship);

        if (ship.invulnerableTicks > 0) ship.invulnerableTicks--;
    }

    for (const photon of state.photons) {
        applyGravityToPhoton(
            photon,
            state.planets,
            state.gameplaySettings.gravityMultiplier,
            state.worldWidth,
            state.worldHeight
        );
        integratePhoton(photon, state.worldWidth, state.worldHeight);
    }

    state.photons = state.photons.filter(p => p.age < SPACE_WAR_CONSTANTS.PHOTON_MAX_AGE_TICKS);
    checkPhotonCollisions(state);

    state.explosions = state.explosions
        .map(e => ({ ...e, ticksRemaining: e.ticksRemaining - 1 }))
        .filter(e => e.ticksRemaining > 0);

    state.tick++;
}

function processShipRespawn(state: SpaceWarState, ship: ShipState): void {
    if (ship.alive || ship.respawnTicksRemaining <= 0) return;

    ship.respawnTicksRemaining--;

    if (ship.respawnTicksRemaining > 0) return;

    const rng = getStateRng(state);
    const pos = findRandomSafePosition(state.planets, state.worldWidth, state.worldHeight, rng);
    persistRngState(state, rng);

    ship.alive = true;
    ship.x = pos.x;
    ship.y = pos.y;
    ship.vx = 0;
    ship.vy = 0;
    ship.weaponEnergy = ship.weaponCapacity;
    ship.shieldEnergy = ship.shieldCapacity;
    ship.invulnerableTicks = SPACE_WAR_CONSTANTS.RESPAWN_INVULNERABILITY_TICKS;
    ship.isCloaked = false;
    ship.hyperspacePhase = null;
    ship.hyperspaceOriginX = null;
    ship.hyperspaceOriginY = null;
    ship.hyperspaceOriginAngle = null;
    ship.control = { ...NEUTRAL_SHIP_CONTROL };
    ship.firePhaserPending = false;
    ship.firePhotonPending = false;
    ship.hyperspacePending = false;

    consumeLastAttacker(ship.slotIndex);
}
