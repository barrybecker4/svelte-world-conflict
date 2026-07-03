import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { GameplaySettings, PlanetState, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { wrapPosition } from '$lib/game/simulation/toroidal';

const DT = SPACE_WAR_CONSTANTS.TICK_MS / 1000;
const cfg = SPACE_WAR_CONSTANTS.CONFIG;

export function resolveShipMaxSpeed(settings: GameplaySettings): number {
    return settings.shipMaxSpeed ?? cfg.SHIP_MAX_SPEED.default;
}

export function resolveShipThrustAccel(settings: GameplaySettings): number {
    return settings.shipThrustAccel ?? cfg.SHIP_THRUST_ACCEL.default;
}

export function normalizeGameplaySettings(settings: GameplaySettings): GameplaySettings {
    return {
        ...settings,
        shipMaxSpeed: resolveShipMaxSpeed(settings),
        shipThrustAccel: resolveShipThrustAccel(settings)
    };
}

export function migrateSpaceWarState(state: SpaceWarState): void {
    state.gameplaySettings = normalizeGameplaySettings(state.gameplaySettings);
}

export function clampShipSpeed(ship: ShipState, maxSpeed: number): void {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed <= maxSpeed) return;
    const scale = maxSpeed / speed;
    ship.vx *= scale;
    ship.vy *= scale;
}

export function applyShipRotation(ship: ShipState): void {
    if (ship.control.rotate === 'left') {
        ship.angle -= SPACE_WAR_CONSTANTS.SHIP_ROTATION_SPEED;
    } else if (ship.control.rotate === 'right') {
        ship.angle += SPACE_WAR_CONSTANTS.SHIP_ROTATION_SPEED;
    }
}

export function predictedShipAngleAfterRotation(
    ship: ShipState,
    rotate: ShipState['control']['rotate']
): number {
    if (rotate === 'left') return ship.angle - SPACE_WAR_CONSTANTS.SHIP_ROTATION_SPEED;
    if (rotate === 'right') return ship.angle + SPACE_WAR_CONSTANTS.SHIP_ROTATION_SPEED;
    return ship.angle;
}

export function applyShipThrust(ship: ShipState, state: SpaceWarState): void {
    if (!ship.control.thrust) return;

    const ticksPerCost = Math.round(
        SPACE_WAR_CONSTANTS.TICK_RATE_HZ / SPACE_WAR_CONSTANTS.THRUST_ENERGY_PER_SEC
    );
    const ticksSince = state.tick - ship.lastImpulseEnergyTick;
    if (ticksSince >= ticksPerCost) {
        if (ship.weaponEnergy < 1) return;
        ship.weaponEnergy -= 1;
        ship.lastImpulseEnergyTick = state.tick;
    }

    const thrustAccel = resolveShipThrustAccel(state.gameplaySettings);
    ship.vx += Math.cos(ship.angle) * thrustAccel;
    ship.vy += Math.sin(ship.angle) * thrustAccel;
    clampShipSpeed(ship, resolveShipMaxSpeed(state.gameplaySettings));
}

export function computeGravityAccel(
    x: number,
    y: number,
    planets: PlanetState[],
    gravityMultiplier: number,
    width: number,
    height: number
): { ax: number; ay: number } {
    let ax = 0;
    let ay = 0;

    for (const planet of planets) {
        const { dx, dy, distSq } = wrappedDeltaAtPosition(x, y, planet, width, height);
        if (distSq < 1) continue;
        const dist = Math.sqrt(distSq);
        const surfaceDist = planet.radius + SPACE_WAR_CONSTANTS.SHIP_RADIUS;
        const effectiveDist = Math.max(dist, surfaceDist);
        const force =
            (SPACE_WAR_CONSTANTS.BASE_GRAVITY_STRENGTH * gravityMultiplier * planet.mass) /
            (effectiveDist * effectiveDist);
        ax += (force * dx) / dist;
        ay += (force * dy) / dist;
    }

    return { ax, ay };
}

/** Leapfrog (kick-drift-kick) integration for gravity — stable orbits without energy drift. */
export function integrateShipMotion(
    ship: ShipState,
    planets: PlanetState[],
    gravityMultiplier: number,
    width: number,
    height: number
): void {
    // Velocity and position are per simulation tick (30 Hz); gravity uses half-tick kicks.
    const halfStep = 0.5;

    const g0 = computeGravityAccel(ship.x, ship.y, planets, gravityMultiplier, width, height);
    ship.vx += g0.ax * halfStep;
    ship.vy += g0.ay * halfStep;

    ship.x += ship.vx;
    ship.y += ship.vy;
    const wrapped = wrapPosition(ship.x, ship.y, width, height);
    ship.x = wrapped.x;
    ship.y = wrapped.y;

    const g1 = computeGravityAccel(ship.x, ship.y, planets, gravityMultiplier, width, height);
    ship.vx += g1.ax * halfStep;
    ship.vy += g1.ay * halfStep;
}

export function rechargeShipEnergy(ship: ShipState): void {
    const rate = SPACE_WAR_CONSTANTS.ENERGY_RECHARGE_PER_SEC * DT;
    ship.weaponEnergy = Math.min(ship.weaponCapacity, ship.weaponEnergy + rate);
    ship.shieldEnergy = Math.min(ship.shieldCapacity, ship.shieldEnergy + rate);
}

export function shiftShipEnergyCapacity(ship: ShipState): void {
    const total = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY;
    const floor = total * SPACE_WAR_CONSTANTS.POOL_CAPACITY_FLOOR_RATIO;
    const shiftRate = 20 * DT;

    if (ship.control.shiftEnergy === 'toWeapon' && ship.shieldCapacity > floor) {
        const amount = Math.min(shiftRate, ship.shieldCapacity - floor);
        ship.shieldCapacity -= amount;
        ship.weaponCapacity += amount;
        ship.shieldEnergy = Math.min(ship.shieldEnergy, ship.shieldCapacity);
    } else if (ship.control.shiftEnergy === 'toShield' && ship.weaponCapacity > floor) {
        const amount = Math.min(shiftRate, ship.weaponCapacity - floor);
        ship.weaponCapacity -= amount;
        ship.shieldCapacity += amount;
        ship.weaponEnergy = Math.min(ship.weaponEnergy, ship.weaponCapacity);
    }
}

function wrappedDeltaAtPosition(
    x: number,
    y: number,
    planet: PlanetState,
    width: number,
    height: number
): { dx: number; dy: number; distSq: number } {
    let dx = planet.x - x;
    let dy = planet.y - y;
    if (dx > width / 2) dx -= width;
    if (dx < -width / 2) dx += width;
    if (dy > height / 2) dy -= height;
    if (dy < -height / 2) dy += height;
    return { dx, dy, distSq: dx * dx + dy * dy };
}
