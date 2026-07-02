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

export function applyShipThrust(ship: ShipState, state: SpaceWarState): void {
    if (!ship.control.thrust) return;
    if (ship.weaponEnergy < 1) return;

    const now = state.tick;
    const ticksSince = now - ship.lastImpulseEnergyTick;
    const ticksPerCost = Math.round(SPACE_WAR_CONSTANTS.TICK_RATE_HZ / SPACE_WAR_CONSTANTS.IMPULSE_ENERGY_PER_SEC);
    if (ticksSince < ticksPerCost) return;

    ship.weaponEnergy -= 1;
    ship.lastImpulseEnergyTick = now;

    const thrustAccel = resolveShipThrustAccel(state.gameplaySettings);
    const ax = Math.cos(ship.angle) * thrustAccel;
    const ay = Math.sin(ship.angle) * thrustAccel;
    ship.vx += ax;
    ship.vy += ay;
}

export function applyGravityToShip(
    ship: ShipState,
    planets: PlanetState[],
    gravityMultiplier: number,
    width: number,
    height: number
): void {
    for (const planet of planets) {
        const { dx, dy, distSq } = wrappedDeltaForShip(ship, planet, width, height);
        if (distSq < 1) continue;
        const dist = Math.sqrt(distSq);
        const surfaceDist = planet.radius + SPACE_WAR_CONSTANTS.SHIP_RADIUS;
        const effectiveDist = Math.max(dist, surfaceDist);
        const force =
            (SPACE_WAR_CONSTANTS.BASE_GRAVITY_STRENGTH * gravityMultiplier * planet.mass) /
            (effectiveDist * effectiveDist);
        ship.vx += (force * dx) / dist * DT;
        ship.vy += (force * dy) / dist * DT;
    }
}

export function integrateShipMotion(ship: ShipState, width: number, height: number): void {
    ship.vx *= SPACE_WAR_CONSTANTS.SHIP_FRICTION;
    ship.vy *= SPACE_WAR_CONSTANTS.SHIP_FRICTION;
    ship.x += ship.vx;
    ship.y += ship.vy;
    const wrapped = wrapPosition(ship.x, ship.y, width, height);
    ship.x = wrapped.x;
    ship.y = wrapped.y;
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

function wrappedDeltaForShip(
    ship: ShipState,
    planet: PlanetState,
    width: number,
    height: number
): { dx: number; dy: number; distSq: number } {
    let dx = planet.x - ship.x;
    let dy = planet.y - ship.y;
    if (dx > width / 2) dx -= width;
    if (dx < -width / 2) dx += width;
    if (dy > height / 2) dy -= height;
    if (dy < -height / 2) dy += height;
    return { dx, dy, distSq: dx * dx + dy * dy };
}
