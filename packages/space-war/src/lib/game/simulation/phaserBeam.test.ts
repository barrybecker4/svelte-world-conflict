import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import {
    computePhaserBeam,
    isPhotonInBeam,
    phaserBeamDisplayEndpoints
} from '#lib/game/simulation/phaserBeam.js';
import { unwrapNearReference } from '#lib/game/simulation/toroidal.js';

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

function makeState(ships: Record<number, ShipState>, overrides: Partial<SpaceWarState> = {}): SpaceWarState {
    return {
        gameId: 'test',
        phase: 'playing',
        gameplaySettings: {
            planetCount: 1,
            worldWidth: 6000,
            worldHeight: 5000,
            gravityMultiplier: 1,
            phaserRange: 300,
            shipMaxSpeed: 8,
            shipThrustAccel: 0.35,
            respawnDelaySec: 3,
            matchMinutes: 5
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 1000,
        worldWidth: 6000,
        worldHeight: 5000,
        players: [],
        ships,
        planets: [],
        photons: [],
        explosions: [],
        tick: 0,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'test',
        rngState: null,
        actionSeq: 0,
        ...overrides
    };
}

describe('computePhaserBeam', () => {
    it('extends to max range from the ship nose when nothing is in the way', () => {
        const ship = makeShip({ x: 100, y: 100, angle: 0 });
        const state = makeState({ 0: ship });

        const beam = computePhaserBeam(state, ship);

        expect(beam.originX).toBeCloseTo(100 + SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET);
        expect(beam.originY).toBeCloseTo(100);
        expect(beam.beamLength).toBe(300);
        expect(beam.endX).toBeCloseTo(100 + SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET + 300);
        expect(beam.endY).toBeCloseTo(100);
        expect(beam.hitX).toBeNull();
        expect(beam.hitShip).toBeNull();
    });

    it('stops at the nearest ship along the beam', () => {
        const ship = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0 });
        const target = makeShip({ slotIndex: 1, x: 120, y: 0 });
        const state = makeState({ 0: ship, 1: target });

        const beam = computePhaserBeam(state, ship);

        expect(beam.beamLength).toBeCloseTo(
            120 - SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET - SPACE_WAR_CONSTANTS.PHASER_SHIP_HIT_RADIUS,
            5
        );
        expect(beam.hitShip).toBe(target);
        expect(beam.hitX).not.toBeNull();
    });

    it('registers a glancing ship hit within the relaxed phaser radius', () => {
        const ship = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0 });
        const target = makeShip({
            slotIndex: 1,
            x: 120,
            y: SPACE_WAR_CONSTANTS.PHASER_SHIP_HIT_RADIUS - 1
        });
        const state = makeState({ 0: ship, 1: target });

        const beam = computePhaserBeam(state, ship);

        expect(beam.hitShip).toBe(target);
    });

    it('stops at a planet before a ship behind it', () => {
        const ship = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0 });
        const target = makeShip({ slotIndex: 1, x: 400, y: 0 });
        const state = makeState(
            { 0: ship, 1: target },
            {
                planets: [{ id: 'p0', x: 150, y: 0, radius: 80, mass: 1 }]
            }
        );

        const beam = computePhaserBeam(state, ship);

        expect(beam.beamLength).toBeCloseTo(150 - SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET - 80, 5);
        expect(beam.hitShip).toBeNull();
        expect(beam.hitX).not.toBeNull();
    });
});

describe('isPhotonInBeam', () => {
    it('hits photons near the beam within the relaxed phaser radius', () => {
        const ship = makeShip({ x: 0, y: 0, angle: 0 });
        const photon = {
            id: 'p1',
            x: 80,
            y: SPACE_WAR_CONSTANTS.PHASER_PHOTON_HIT_RADIUS - 1,
            vx: 0,
            vy: 0,
            ownerId: 1,
            age: 0
        };

        expect(isPhotonInBeam(ship, photon, 300, 6000, 5000)).toBe(true);
    });

    it('misses photons outside the relaxed phaser radius', () => {
        const ship = makeShip({ x: 0, y: 0, angle: 0 });
        const photon = {
            id: 'p1',
            x: 80,
            y: SPACE_WAR_CONSTANTS.PHASER_PHOTON_HIT_RADIUS + 2,
            vx: 0,
            vy: 0,
            ownerId: 1,
            age: 0
        };

        expect(isPhotonInBeam(ship, photon, 300, 6000, 5000)).toBe(false);
    });
});

describe('phaserBeamDisplayEndpoints', () => {
    it('aligns beam with unwrapped ship hull near a toroidal seam', () => {
        const shipX = 5990;
        const shipY = 100;
        const angle = 0;
        const beamLength = 200;
        const worldWidth = 6000;
        const worldHeight = 5000;
        const refX = 3000;
        const refY = 2500;

        const endpoints = phaserBeamDisplayEndpoints(
            { shipX, shipY, angle, beamLength },
            refX,
            refY,
            worldWidth,
            worldHeight
        );

        const { x: unwrappedShipX } = unwrapNearReference(shipX, shipY, refX, refY, worldWidth, worldHeight);
        const noseX = unwrappedShipX + SPACE_WAR_CONSTANTS.SHIP_NOSE_OFFSET;

        expect(endpoints.originX).toBeCloseTo(noseX);
        expect(endpoints.originY).toBeCloseTo(shipY);
        expect(endpoints.endX - endpoints.originX).toBeCloseTo(beamLength);
        expect(endpoints.endY).toBeCloseTo(endpoints.originY);
    });
});
