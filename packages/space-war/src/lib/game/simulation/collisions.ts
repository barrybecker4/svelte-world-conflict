import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PhotonState, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { wrapPosition, wrappedDelta } from '$lib/game/simulation/toroidal';
import { destroyShip } from '$lib/game/simulation/combat';

const DT = SPACE_WAR_CONSTANTS.TICK_MS / 1000;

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
                    ship.shieldEnergy -= photonDamage;
                    if (ship.shieldEnergy <= 0) {
                        ship.shieldEnergy = 0;
                        destroyShip(state, ship.slotIndex);
                    }
                }
                destroyed = true;
                break;
            }
        }

        if (!destroyed) remaining.push(photon);
    }

    state.photons = remaining;
}

export interface ShipPlanetContact {
    contactX: number;
    contactY: number;
    normalX: number;
    normalY: number;
    shipSlotIndex: number;
}

export function collectDamagingPlanetContacts(state: SpaceWarState): ShipPlanetContact[] {
    const contacts: ShipPlanetContact[] = [];
    const minDist = (planetRadius: number) => planetRadius + SPACE_WAR_CONSTANTS.SHIP_RADIUS;

    for (const ship of Object.values(state.ships)) {
        if (!ship.alive || ship.respawnTicksRemaining > 0) continue;
        if (ship.hyperspacePhase !== null) continue;
        if (ship.invulnerableTicks > 0) continue;

        for (const planet of state.planets) {
            const { dx, dy, dist } = wrappedDelta(
                planet.x,
                planet.y,
                ship.x,
                ship.y,
                state.worldWidth,
                state.worldHeight
            );
            const surfaceDist = minDist(planet.radius);
            if (dist >= surfaceDist) continue;

            if (dist > 0) {
                const towardX = dx / dist;
                const towardY = dy / dist;
                contacts.push({
                    contactX: planet.x + towardX * planet.radius,
                    contactY: planet.y + towardY * planet.radius,
                    normalX: towardX,
                    normalY: towardY,
                    shipSlotIndex: ship.slotIndex
                });
            } else {
                contacts.push({
                    contactX: planet.x + planet.radius,
                    contactY: planet.y,
                    normalX: 1,
                    normalY: 0,
                    shipSlotIndex: ship.slotIndex
                });
            }
            break;
        }
    }

    return contacts;
}

export function resolveShipPlanetContact(state: SpaceWarState, ship: ShipState): void {
    if (!ship.alive || ship.respawnTicksRemaining > 0) return;

    const minDist = (planetRadius: number) => planetRadius + SPACE_WAR_CONSTANTS.SHIP_RADIUS;
    const drain = SPACE_WAR_CONSTANTS.PLANET_SHIELD_DRAIN_PER_SEC * DT;

    for (const planet of state.planets) {
        const { dx, dy, dist } = wrappedDelta(
            ship.x,
            ship.y,
            planet.x,
            planet.y,
            state.worldWidth,
            state.worldHeight
        );
        const surfaceDist = minDist(planet.radius);
        if (dist >= surfaceDist) continue;

        let nx: number;
        let ny: number;
        if (dist > 0) {
            nx = -dx / dist;
            ny = -dy / dist;
        } else {
            nx = 1;
            ny = 0;
        }
        const approachSpeed = Math.max(0, -(ship.vx * nx + ship.vy * ny));

        if (ship.invulnerableTicks <= 0) {
            recordDamageAttacker(ship.slotIndex, ship.slotIndex);
            if (approachSpeed >= SPACE_WAR_CONSTANTS.PLANET_IMPACT_DEATH_SPEED) {
                destroyShip(state, ship.slotIndex);
                return;
            }
            if (ship.shieldEnergy <= 0) {
                destroyShip(state, ship.slotIndex);
                return;
            }
            ship.shieldEnergy -= drain;
            if (ship.shieldEnergy <= 0) {
                ship.shieldEnergy = 0;
                destroyShip(state, ship.slotIndex);
                return;
            }
        }

        ship.x = planet.x + nx * surfaceDist;
        ship.y = planet.y + ny * surfaceDist;
        const wrapped = wrapPosition(ship.x, ship.y, state.worldWidth, state.worldHeight);
        ship.x = wrapped.x;
        ship.y = wrapped.y;

        const towardX = dist > 0 ? dx / dist : -nx;
        const towardY = dist > 0 ? dy / dist : -ny;
        const inwardSpeed = ship.vx * towardX + ship.vy * towardY;
        if (inwardSpeed > 0) {
            ship.vx -= inwardSpeed * towardX;
            ship.vy -= inwardSpeed * towardY;
        }

        break;
    }
}

export function isShipActive(ship: ShipState): boolean {
    return ship.alive && ship.respawnTicksRemaining <= 0 && ship.hyperspacePhase === null;
}
