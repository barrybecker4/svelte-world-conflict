import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PhotonState, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { wrappedDelta } from '$lib/game/simulation/toroidal';
import { applyShieldDamage, destroyShip } from '$lib/game/simulation/combat';

const lastDamageBySlot = new Map<number, number>();

export function recordDamageAttacker(victimSlot: number, attackerSlot: number): void {
    lastDamageBySlot.set(victimSlot, attackerSlot);
}

export function consumeLastAttacker(victimSlot: number): number | null {
    const attacker = lastDamageBySlot.get(victimSlot) ?? null;
    lastDamageBySlot.delete(victimSlot);
    return attacker;
}

export function checkPhotonCollisions(state: SpaceWarState): void {
    const photonDamage = SPACE_WAR_CONSTANTS.BASE_PHASER_DAMAGE * SPACE_WAR_CONSTANTS.PHOTON_DAMAGE_MULTIPLIER;
    const remaining: PhotonState[] = [];

    for (const photon of state.photons) {
        let destroyed = false;

        for (const planet of state.planets) {
            const { dist } = wrappedDelta(photon.x, photon.y, planet.x, planet.y, state.worldWidth, state.worldHeight);
            if (dist < planet.radius + SPACE_WAR_CONSTANTS.PHOTON_RADIUS) {
                destroyed = true;
                break;
            }
        }
        if (destroyed) continue;

        for (const ship of Object.values(state.ships)) {
            if (!ship.alive || ship.respawnTicksRemaining > 0) continue;
            if (ship.isCloaked) continue;
            if (ship.invulnerableTicks > 0) continue;
            if (ship.slotIndex === photon.ownerId) continue;

            const { dist } = wrappedDelta(photon.x, photon.y, ship.x, ship.y, state.worldWidth, state.worldHeight);
            if (dist < SPACE_WAR_CONSTANTS.SHIP_RADIUS + SPACE_WAR_CONSTANTS.PHOTON_RADIUS) {
                recordDamageAttacker(ship.slotIndex, photon.ownerId);
                if (ship.shieldEnergy <= 0) {
                    destroyShip(state, ship.slotIndex);
                } else {
                    applyShieldDamage(ship, photonDamage, state);
                }
                destroyed = true;
                break;
            }
        }

        if (!destroyed) remaining.push(photon);
    }

    state.photons = remaining;
}

export function checkPlanetContact(state: SpaceWarState): void {
    const drain = SPACE_WAR_CONSTANTS.PLANET_SHIELD_DRAIN_PER_SEC * (SPACE_WAR_CONSTANTS.TICK_MS / 1000);

    for (const ship of Object.values(state.ships)) {
        if (!ship.alive || ship.respawnTicksRemaining > 0) continue;
        if (ship.invulnerableTicks > 0) continue;

        for (const planet of state.planets) {
            const { dist } = wrappedDelta(ship.x, ship.y, planet.x, planet.y, state.worldWidth, state.worldHeight);
            if (dist < planet.radius + SPACE_WAR_CONSTANTS.SHIP_RADIUS) {
                recordDamageAttacker(ship.slotIndex, ship.slotIndex);
                if (ship.shieldEnergy <= 0) {
                    destroyShip(state, ship.slotIndex);
                } else {
                    ship.shieldEnergy -= drain;
                    if (ship.shieldEnergy <= 0) {
                        ship.shieldEnergy = 0;
                        destroyShip(state, ship.slotIndex);
                    }
                }
                break;
            }
        }
    }
}

export function isShipActive(ship: ShipState): boolean {
    return ship.alive && ship.respawnTicksRemaining <= 0 && ship.hyperspacePhase === null;
}
