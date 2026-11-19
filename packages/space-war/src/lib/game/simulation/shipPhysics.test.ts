import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { Player, ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import {
    applyShipThrust,
    clampShipSpeed,
    migrateSpaceWarState,
    resolveShipMaxSpeed
} from '#lib/game/simulation/shipPhysics.js';
import { simulateTick } from '#lib/game/simulation/tick.js';

function makeState(ship: ShipState, gameplayOverrides: Partial<SpaceWarState['gameplaySettings']> = {}): SpaceWarState {
    const player: Player = { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 };
    return {
        gameId: 'test',
        phase: 'playing',
        gameplaySettings: {
            planetCount: 0,
            worldWidth: 4000,
            worldHeight: 3000,
            gravityMultiplier: 0,
            phaserRange: 300,
            shipMaxSpeed: 3,
            shipThrustAccel: 2,
            respawnDelaySec: 3,
            matchMinutes: 5,
            ...gameplayOverrides
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 10000,
        worldWidth: 4000,
        worldHeight: 3000,
        players: [player],
        ships: { 0: ship },
        planets: [],
        photons: [],
        explosions: [],
        tick: 0,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'test',
        rngState: 0,
        actionSeq: 0
    };
}

function makeShip(overrides: Partial<ShipState> = {}): ShipState {
    const halfCapacity = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY / 2;
    return {
        slotIndex: 0,
        x: 2000,
        y: 1500,
        angle: 0,
        vx: 0,
        vy: 0,
        weaponEnergy: halfCapacity,
        shieldEnergy: halfCapacity,
        weaponCapacity: halfCapacity,
        shieldCapacity: halfCapacity,
        alive: true,
        invulnerableTicks: 0,
        respawnTicksRemaining: 0,
        isCloaked: false,
        hyperspacePhase: null,
        hyperspaceTicksRemaining: 0,
        hyperspaceOriginX: null,
        hyperspaceOriginY: null,
        hyperspaceOriginAngle: null,
        control: { ...NEUTRAL_SHIP_CONTROL, thrust: true },
        firePhaserPending: false,
        firePhotonPending: false,
        hyperspacePending: false,
        lastImpulseEnergyTick: -100,
        lastCloakEnergyTick: 0,
        ...overrides
    };
}

function maxSpeedAfterTicks(state: SpaceWarState, ticks: number): number {
    let maxObserved = 0;
    for (let i = 0; i < ticks; i++) {
        simulateTick(state);
        const speed = Math.hypot(state.ships[0]!.vx, state.ships[0]!.vy);
        maxObserved = Math.max(maxObserved, speed);
    }
    return maxObserved;
}

describe('ship max speed cap', () => {
    it('reaches shipMaxSpeed within about a second of sustained thrust', () => {
        const maxSpeed = 10;
        const state = makeState(
            makeShip({
                vx: 0,
                vy: 0,
                control: { ...NEUTRAL_SHIP_CONTROL, thrust: true }
            }),
            { shipMaxSpeed: maxSpeed, shipThrustAccel: 0.5 }
        );
        const maxObserved = maxSpeedAfterTicks(state, SPACE_WAR_CONSTANTS.TICK_RATE_HZ);
        expect(maxObserved).toBeGreaterThanOrEqual(maxSpeed - 0.05);
    });

    it('applies thrust every tick while the impulse key is held', () => {
        const state = makeState(
            makeShip({
                vx: 0,
                vy: 0,
                control: { ...NEUTRAL_SHIP_CONTROL, thrust: true }
            }),
            { shipMaxSpeed: 40, shipThrustAccel: 2 }
        );
        simulateTick(state);
        const speedAfterOneTick = Math.hypot(state.ships[0]!.vx, state.ships[0]!.vy);
        expect(speedAfterOneTick).toBeGreaterThan(0);
        simulateTick(state);
        const speedAfterTwoTicks = Math.hypot(state.ships[0]!.vx, state.ships[0]!.vy);
        expect(speedAfterTwoTicks).toBeGreaterThan(speedAfterOneTick);
    });

    it('caps thrust-only acceleration at shipMaxSpeed in open space', () => {
        const state = makeState(makeShip());
        const maxObserved = maxSpeedAfterTicks(state, 300);
        expect(maxObserved).toBeLessThanOrEqual(state.gameplaySettings.shipMaxSpeed + 1e-6);
    });

    it('falls back to default max speed when gameplaySettings.shipMaxSpeed is missing', () => {
        const state = makeState(makeShip());
        delete (state.gameplaySettings as Partial<typeof state.gameplaySettings>).shipMaxSpeed;
        migrateSpaceWarState(state);
        const maxObserved = maxSpeedAfterTicks(state, 300);
        expect(maxObserved).toBeLessThanOrEqual(SPACE_WAR_CONSTANTS.CONFIG.SHIP_MAX_SPEED.default + 1e-6);
    });

    it('resolveShipMaxSpeed uses configured value when present', () => {
        expect(resolveShipMaxSpeed({ shipMaxSpeed: 5 } as SpaceWarState['gameplaySettings'])).toBe(5);
    });

    it('clampShipSpeed limits velocity magnitude', () => {
        const ship = makeShip({ vx: 10, vy: 0 });
        clampShipSpeed(ship, 3);
        expect(Math.hypot(ship.vx, ship.vy)).toBeCloseTo(3);
    });

    it('allows gravity sling above shipMaxSpeed when not thrusting', () => {
        const state = makeState(
            makeShip({
                x: 2400,
                y: 1500,
                angle: Math.PI / 2,
                vx: 0,
                vy: 0,
                control: { ...NEUTRAL_SHIP_CONTROL, thrust: false }
            }),
            { gravityMultiplier: 2, planetCount: 1, shipMaxSpeed: 2 }
        );
        state.planets = [{ id: 'p0', x: 2000, y: 1500, radius: 80, mass: 2 }];
        const maxObserved = maxSpeedAfterTicks(state, 90);
        expect(maxObserved).toBeGreaterThan(state.gameplaySettings.shipMaxSpeed);
    });
});

describe('thrust energy', () => {
    it('drains energy while thrusting at THRUST_ENERGY_PER_SEC', () => {
        const state = makeState(makeShip({ weaponEnergy: 10, lastImpulseEnergyTick: -1000 }));
        const ship = state.ships[0]!;
        const ticksPerCost = Math.round(SPACE_WAR_CONSTANTS.TICK_RATE_HZ / SPACE_WAR_CONSTANTS.THRUST_ENERGY_PER_SEC);
        for (let i = 0; i < ticksPerCost; i++) {
            state.tick = i;
            applyShipThrust(ship, state);
        }
        expect(ship.weaponEnergy).toBe(9);
    });

    it('stops thrusting when energy is depleted', () => {
        const state = makeState(makeShip({ weaponEnergy: 0, lastImpulseEnergyTick: -100 }));
        applyShipThrust(state.ships[0]!, state);
        expect(state.ships[0]!.vx).toBe(0);
        expect(state.ships[0]!.vy).toBe(0);
    });
});

describe('orbit stability', () => {
    it('coasts in a stable-ish orbit without thrust', () => {
        const G = SPACE_WAR_CONSTANTS.BASE_GRAVITY_STRENGTH;
        const orbitRadius = 200;
        const px = 1000;
        const py = 750;
        const vCirc = Math.sqrt(G / orbitRadius);
        const state = makeState(
            makeShip({
                x: px + orbitRadius,
                y: py,
                vx: 0,
                vy: vCirc,
                control: { ...NEUTRAL_SHIP_CONTROL, thrust: false }
            }),
            {
                gravityMultiplier: 1,
                planetCount: 1,
                shipMaxSpeed: 10,
                shipThrustAccel: 0.5,
                worldWidth: 2000,
                worldHeight: 1500
            }
        );
        state.worldWidth = 2000;
        state.worldHeight = 1500;
        state.planets = [{ id: 'p0', x: px, y: py, radius: 80, mass: 1 }];
        const surfaceDist = 80 + SPACE_WAR_CONSTANTS.SHIP_RADIUS;

        for (let i = 0; i < 450; i++) {
            simulateTick(state);
            const ship = state.ships[0]!;
            const dist = Math.hypot(ship.x - px, ship.y - py);
            expect(dist).toBeGreaterThanOrEqual(surfaceDist);
            expect(ship.alive).toBe(true);
        }
    });
});
