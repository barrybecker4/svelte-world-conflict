import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { PhotonState, ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { unwrapNearReference, wrappedDelta } from '#lib/game/simulation/toroidal.js';

export interface PhaserFlashDisplay {
    slotIndex: number;
    /** Frozen heading at fire; origin follows the ship each frame. */
    angle: number;
    beamLength: number;
    /** `performance.now()` when the beam was fired; alpha fades from this. */
    startedAt: number;
}

/** Long enough to read on screen (~15 frames), short enough to feel like a zap. */
export const PHASER_FLASH_MS = 250;
const PHASER_FLASH_HOLD_FRACTION = 0.4;

/** Full brightness for the first part of the flash, then a linear fade to 0. */
export function phaserFlashAlpha(startedAt: number, now: number): number {
    const t = (now - startedAt) / PHASER_FLASH_MS;
    if (t < 0) return 1;
    if (t >= 1) return 0;
    if (t < PHASER_FLASH_HOLD_FRACTION) return 1;
    return (1 - t) / (1 - PHASER_FLASH_HOLD_FRACTION);
}

/** Adds new flashes alongside any still showing, so one ship's beam never cancels another's. */
export function addPhaserFlashes(
    existing: readonly PhaserFlashDisplay[],
    spawns: readonly Omit<PhaserFlashDisplay, 'startedAt'>[],
    now: number
): PhaserFlashDisplay[] {
    const live = existing.filter(f => phaserFlashAlpha(f.startedAt, now) > 0);
    return [...live, ...spawns.map(f => ({ ...f, startedAt: now }))];
}

export interface PhaserBeamResult {
    beamLength: number;
    originX: number;
    originY: number;
    endX: number;
    endY: number;
    hitX: number | null;
    hitY: number | null;
    hitShip: ShipState | null;
}

export function shipNosePosition(ship: ShipState, angle = ship.angle): { x: number; y: number } {
    const offset = SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET;
    return {
        x: ship.x + Math.cos(angle) * offset,
        y: ship.y + Math.sin(angle) * offset
    };
}

export function computePhaserBeam(state: SpaceWarState, ship: ShipState, angle = ship.angle): PhaserBeamResult {
    const range = state.gameplaySettings.phaserRange;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const { x: originX, y: originY } = shipNosePosition(ship, angle);
    const endX = originX + cos * range;
    const endY = originY + sin * range;

    let closestDist = range;
    let hitShip: ShipState | null = null;

    for (const other of Object.values(state.ships)) {
        if (other.slotIndex === ship.slotIndex) continue;
        if (!other.alive || other.respawnTicksRemaining > 0) continue;
        if (other.isCloaked) continue;
        if (other.invulnerableTicks > 0) continue;

        const hit = rayCircleIntersect(
            originX,
            originY,
            endX,
            endY,
            other.x,
            other.y,
            SPACE_WAR_CONSTANTS.PHASER_SHIP_HIT_RADIUS,
            state.worldWidth,
            state.worldHeight
        );
        if (hit !== null && hit < closestDist) {
            closestDist = hit;
            hitShip = other;
        }
    }

    for (const planet of state.planets) {
        const hit = rayCircleIntersect(
            originX,
            originY,
            endX,
            endY,
            planet.x,
            planet.y,
            planet.radius,
            state.worldWidth,
            state.worldHeight
        );
        if (hit !== null && hit < closestDist) {
            closestDist = hit;
            hitShip = null;
        }
    }

    const beamLength = closestDist;
    const actualEndX = originX + cos * beamLength;
    const actualEndY = originY + sin * beamLength;
    const blocked = closestDist < range;

    return {
        beamLength,
        originX,
        originY,
        endX: actualEndX,
        endY: actualEndY,
        hitX: blocked ? actualEndX : null,
        hitY: blocked ? actualEndY : null,
        hitShip
    };
}

export function isPhotonInBeam(
    ship: ShipState,
    photon: PhotonState,
    beamLength: number,
    width: number,
    height: number,
    angle = ship.angle
): boolean {
    const { x: originX, y: originY } = shipNosePosition(ship, angle);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const endX = originX + cos * beamLength;
    const endY = originY + sin * beamLength;

    const hit = rayCircleIntersect(
        originX,
        originY,
        endX,
        endY,
        photon.x,
        photon.y,
        SPACE_WAR_CONSTANTS.PHASER_PHOTON_HIT_RADIUS,
        width,
        height
    );
    return hit !== null;
}

export function rayCircleIntersect(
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

    const entryDist = t - Math.sqrt(radius * radius - perpDist * perpDist);
    if (entryDist < 0 || entryDist > rayLen) return null;
    return entryDist;
}

/** Beam endpoints in viewport space, aligned with the unwrapped ship hull. */
export function phaserBeamDisplayEndpoints(
    flash: { shipX: number; shipY: number; angle: number; beamLength: number },
    refX: number,
    refY: number,
    worldWidth: number,
    worldHeight: number
): { originX: number; originY: number; endX: number; endY: number } {
    const { x, y } = unwrapNearReference(flash.shipX, flash.shipY, refX, refY, worldWidth, worldHeight);
    const cos = Math.cos(flash.angle);
    const sin = Math.sin(flash.angle);
    const offset = SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET;
    const originX = x + cos * offset;
    const originY = y + sin * offset;
    return {
        originX,
        originY,
        endX: originX + cos * flash.beamLength,
        endY: originY + sin * flash.beamLength
    };
}

export function findShipsThatFiredPhaser(prev: SpaceWarState, next: SpaceWarState): ShipState[] {
    const fired: ShipState[] = [];
    for (const ship of Object.values(next.ships)) {
        const prevShip = prev.ships[ship.slotIndex];
        if (prevShip?.firePhaserPending && !ship.firePhaserPending) {
            fired.push(ship);
        }
    }
    return fired;
}
