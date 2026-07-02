import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '$lib/game/constants/gameConstants';
import { NEUTRAL_SHIP_CONTROL } from '$lib/game/constants/shipControl';
import type { ShipState, SpaceWarState } from '$lib/game/entities/gameTypes';
import { computePhaserBeam } from '$lib/game/simulation/phaserBeam';
import { reduceSpaceWar } from '$lib/game/actions/reduce';

function makeShip(overrides: Partial<ShipState> = {}): ShipState {
    const halfCapacity = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY / 2;
    return {
        slotIndex: 0,
        x: 0,
        y: 0,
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
        control: { ...NEUTRAL_SHIP_CONTROL },
        firePhaserPending: false,
        firePhotonPending: false,
        hyperspacePending: false,
        lastImpulseEnergyTick: 0,
        lastCloakEnergyTick: 0,
        ...overrides
    };
}

function makeState(ship: ShipState): SpaceWarState {
    return {
        gameId: 'test',
        phase: 'playing',
        gameplaySettings: {
            planetCount: 0,
            worldWidth: 6000,
            worldHeight: 5000,
            gravityMultiplier: 0,
            phaserRange: 300,
            shipMaxSpeed: 8,
            shipThrustAccel: 1,
            respawnDelaySec: 3,
            matchMinutes: 5
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 1000,
        worldWidth: 6000,
        worldHeight: 5000,
        players: [],
        ships: { 0: ship },
        planets: [],
        photons: [],
        explosions: [],
        tick: 0,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'test',
        rngState: null,
        actionSeq: 0
    };
}

describe('phaser fire order', () => {
    it('fires along the post-rotation ship angle on the same tick', () => {
        const ship = makeShip({
            angle: 0,
            control: { ...NEUTRAL_SHIP_CONTROL, rotate: 'right' },
            firePhaserPending: true
        });
        const state = makeState(ship);

        reduceSpaceWar(state, { type: 'tickFrame' });

        const beam = computePhaserBeam(state, state.ships[0]!);
        const expectedAngle = SPACE_WAR_CONSTANTS.SHIP_ROTATION_SPEED;
        expect(state.ships[0]!.angle).toBeCloseTo(expectedAngle);
        expect(beam.endX).toBeCloseTo(
            SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET * Math.cos(expectedAngle) +
                300 * Math.cos(expectedAngle),
            5
        );
        expect(beam.endY).toBeCloseTo(
            SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET * Math.sin(expectedAngle) +
                300 * Math.sin(expectedAngle),
            5
        );
    });
});
