import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { PhotonState, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { consumeLastAttacker } from '$lib/game/simulation/collisions';
import { wrappedDelta } from '$lib/game/simulation/toroidal';

export function tryFirePhaser(state: SpaceWarState, ship: ShipState): void {
    if (ship.isCloaked) return;
    if (ship.weaponEnergy < SPACE_WAR_CONSTANTS.PHASER_ENERGY_COST) return;

    ship.weaponEnergy -= SPACE_WAR_CONSTANTS.PHASER_ENERGY_COST;
    const range = state.gameplaySettings.phaserRange;
    const damage = SPACE_WAR_CONSTANTS.BASE_PHASER_DAMAGE;

    const endX = ship.x + Math.cos(ship.angle) * range;
    const endY = ship.y + Math.sin(ship.angle) * range;

    state.photons = state.photons.filter(photon => {
        if (!isPhotonInBeam(ship, photon, endX, endY, range, state.worldWidth, state.worldHeight)) {
            return true;
        }
        return false;
    });

    let closestShip: ShipState | null = null;
    let closestDist = range + 1;

    for (const other of Object.values(state.ships)) {
        if (other.slotIndex === ship.slotIndex) continue;
        if (!other.alive || other.respawnTicksRemaining > 0) continue;
        if (other.isCloaked) continue;
        if (other.invulnerableTicks > 0) continue;

        const hit = rayCircleIntersect(
            ship.x,
            ship.y,
            endX,
            endY,
            other.x,
            other.y,
            SPACE_WAR_CONSTANTS.SHIP_RADIUS,
            state.worldWidth,
            state.worldHeight
        );
        if (hit !== null && hit < closestDist) {
            closestDist = hit;
            closestShip = other;
        }
    }

    if (closestShip) {
        applyShieldDamage(closestShip, damage, state);
    }
}

export function tryFirePhoton(state: SpaceWarState, ship: ShipState): void {
    if (ship.isCloaked) return;
    if (ship.weaponEnergy < SPACE_WAR_CONSTANTS.PHOTON_ENERGY_COST) return;

    ship.weaponEnergy -= SPACE_WAR_CONSTANTS.PHOTON_ENERGY_COST;
    const speed = SPACE_WAR_CONSTANTS.PHOTON_SPEED;
    const photon: PhotonState = {
        id: `photon-${state.nextPhotonId++}`,
        x: ship.x + Math.cos(ship.angle) * (SPACE_WAR_CONSTANTS.SHIP_RADIUS + 4),
        y: ship.y + Math.sin(ship.angle) * (SPACE_WAR_CONSTANTS.SHIP_RADIUS + 4),
        vx: ship.vx + Math.cos(ship.angle) * speed,
        vy: ship.vy + Math.sin(ship.angle) * speed,
        ownerId: ship.slotIndex,
        age: 0
    };
    state.photons.push(photon);
}

function applyShieldDamage(ship: ShipState, damage: number, state: SpaceWarState): void {
    if (ship.invulnerableTicks > 0) return;
    ship.shieldEnergy -= damage;
    if (ship.shieldEnergy <= 0) {
        ship.shieldEnergy = 0;
        destroyShip(state, ship.slotIndex);
    }
}

export function destroyShip(state: SpaceWarState, slotIndex: number): void {
    const ship = state.ships[slotIndex];
    if (!ship || !ship.alive) return;

    ship.alive = false;
    ship.vx = 0;
    ship.vy = 0;
    ship.isCloaked = false;
    ship.hyperspacePhase = null;
    ship.respawnTicksRemaining =
        state.gameplaySettings.respawnDelaySec * SPACE_WAR_CONSTANTS.TICK_RATE_HZ;

    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (player) player.deaths++;

    state.explosions.push({
        id: `explosion-${state.nextExplosionId++}`,
        x: ship.x,
        y: ship.y,
        ticksRemaining: 20
    });

    const killer = consumeLastAttacker(slotIndex);
    if (killer !== null && killer !== slotIndex) {
        const killerPlayer = state.players.find(p => p.slotIndex === killer);
        if (killerPlayer) killerPlayer.kills++;
    }
}

function isPhotonInBeam(
    ship: ShipState,
    photon: PhotonState,
    endX: number,
    endY: number,
    range: number,
    width: number,
    height: number
): boolean {
    const { dist } = wrappedDelta(ship.x, ship.y, photon.x, photon.y, width, height);
    if (dist > range + SPACE_WAR_CONSTANTS.PHOTON_RADIUS) return false;

    const hit = rayCircleIntersect(
        ship.x,
        ship.y,
        endX,
        endY,
        photon.x,
        photon.y,
        SPACE_WAR_CONSTANTS.PHOTON_RADIUS,
        width,
        height
    );
    return hit !== null;
}

function rayCircleIntersect(
    ox: number,
    oy: number,
    ex: number,
    ey: number,
    cx: number,
    cy: number,
    radius: number,
    width: number,
    height: number
): number | null {
    const { dx, dy, dist } = wrappedDelta(ox, oy, cx, cy, width, height);
    const rdx = ex - ox;
    const rdy = ey - oy;
    const rayLen = Math.hypot(rdx, rdy);
    if (rayLen < 0.001) return null;

    const ux = rdx / rayLen;
    const uy = rdy / rayLen;
    const t = dx * ux + dy * uy;
    if (t < 0 || t > rayLen) return null;

    const closestX = dx - t * ux;
    const closestY = dy - t * uy;
    const perpDist = Math.hypot(closestX, closestY);
    if (perpDist > radius) return null;
    return t;
}

export { applyShieldDamage };
