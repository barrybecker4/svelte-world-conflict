import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { hyperspacePhaseProgress, startHyperspace, updateHyperspace } from '#lib/game/simulation/hyperspace.js';
import { getHyperspaceShipAlpha } from '#lib/game/rendering/drawHyperspace.js';

function makeShip(overrides: Partial<ShipState> = {}): ShipState {
    return {
        slotIndex: 0,
        x: 100,
        y: 200,
        angle: 0.5,
        vx: 0,
        vy: 0,
        weaponEnergy: 50,
        shieldEnergy: 50,
        weaponCapacity: 50,
        shieldCapacity: 50,
        alive: true,
        invulnerableTicks: 0,
        respawnTicksRemaining: 0,
        isCloaked: false,
        hyperspacePhase: null,
        hyperspaceTicksRemaining: 0,
        hyperspaceOriginX: null,
        hyperspaceOriginY: null,
        hyperspaceOriginAngle: null,
        control: { ...NEUTRAL_SHIP_CONTROL },
        firePhaserPending: false,
        firePhotonPending: false,
        hyperspacePending: false,
        lastImpulseEnergyTick: 0,
        lastCloakEnergyTick: 0,
        ...overrides
    };
}

function makeState(): SpaceWarState {
    return {
        gameId: 'sw-hyperspace-test',
        phase: 'playing',
        gameplaySettings: {
            planetCount: 2,
            worldWidth: 2000,
            worldHeight: 1500,
            gravityMultiplier: 1,
            phaserRange: 300,
            shipMaxSpeed: 8,
            shipThrustAccel: 0.35,
            respawnDelaySec: 3,
            matchMinutes: 5
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 1000,
        worldWidth: 2000,
        worldHeight: 1500,
        players: [],
        ships: {},
        planets: [],
        photons: [],
        explosions: [],
        winnerId: undefined,
        tick: 0,
        nextPhotonId: 0,
        nextExplosionId: 0,
        rngSeed: 'seed',
        rngState: 0,
        actionSeq: 0
    };
}

describe('hyperspace', () => {
    it('stores origin when jumping', () => {
        const ship = makeShip();
        startHyperspace(makeState(), ship);

        expect(ship.hyperspacePhase).toBe('out');
        expect(ship.hyperspaceOriginX).toBe(100);
        expect(ship.hyperspaceOriginY).toBe(200);
        expect(ship.hyperspaceOriginAngle).toBe(0.5);
    });

    it('teleports after out phase and clears origin when complete', () => {
        const state = makeState();
        const ship = makeShip();
        startHyperspace(state, ship);

        for (let i = 0; i < SPACE_WAR_CONSTANTS.HYPERSPACE_OUT_TICKS; i++) {
            updateHyperspace(state, ship);
        }

        expect(ship.hyperspacePhase).toBe('in');
        expect(ship.x).not.toBe(100);
        expect(ship.hyperspaceOriginX).toBe(100);

        for (let i = 0; i < SPACE_WAR_CONSTANTS.HYPERSPACE_IN_TICKS; i++) {
            updateHyperspace(state, ship);
        }

        expect(ship.hyperspacePhase).toBeNull();
        expect(ship.hyperspaceOriginX).toBeNull();
    });

    it('reports phase progress for dissolve and coalesce timing', () => {
        const ship = makeShip({
            hyperspacePhase: 'out',
            hyperspaceTicksRemaining: SPACE_WAR_CONSTANTS.HYPERSPACE_OUT_TICKS
        });
        expect(hyperspacePhaseProgress(ship)).toBe(0);

        ship.hyperspaceTicksRemaining = SPACE_WAR_CONSTANTS.HYPERSPACE_OUT_TICKS / 2;
        expect(hyperspacePhaseProgress(ship)).toBeCloseTo(0.5);

        ship.hyperspacePhase = 'in';
        ship.hyperspaceTicksRemaining = 1;
        expect(getHyperspaceShipAlpha('in', hyperspacePhaseProgress(ship))).toBeGreaterThan(0.5);
    });
});
