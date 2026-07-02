import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import { NEUTRAL_SHIP_CONTROL } from '$lib/game/constants/shipControl';
import type { Player, ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import {
    clampShipSpeed,
    migrateSpaceWarState,
    resolveShipMaxSpeed
} from '$lib/game/simulation/shipPhysics';
import { simulateTick } from '$lib/game/simulation/tick';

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

    it('caps speed after gravity adds velocity near a planet', () => {
        const state = makeState(
            makeShip({
                x: 2100,
                y: 1500,
                angle: Math.PI / 2,
                vx: 0,
                vy: 0,
                control: { ...NEUTRAL_SHIP_CONTROL, thrust: true }
            }),
            { gravityMultiplier: 2, planetCount: 1, shipMaxSpeed: 3 }
        );
        state.planets = [{ id: 'p0', x: 2000, y: 1500, radius: 80, mass: 2 }];
        const maxObserved = maxSpeedAfterTicks(state, 900);
        expect(maxObserved).toBeLessThanOrEqual(state.gameplaySettings.shipMaxSpeed + 1e-6);
    });
});
