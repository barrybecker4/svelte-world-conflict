import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { PlanetState, Player, ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import {
    checkPhotonCollisions,
    collectDamagingPlanetContacts,
    resolveShipPlanetContact
} from '#lib/game/simulation/collisions.js';
import { wrappedDelta } from '#lib/game/simulation/toroidal.js';

const PLANET: PlanetState = {
    id: 'p0',
    x: 1000,
    y: 1000,
    radius: SPACE_WAR_CONSTANTS.PLANET_RADIUS,
    mass: 1
};

function makeShip(overrides: Partial<ShipState> = {}): ShipState {
    const halfCapacity = SPACE_WAR_CONSTANTS.TOTAL_ENERGY_CAPACITY / 2;
    return {
        slotIndex: 0,
        x: 1000,
        y: 1000,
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
    const player: Player = { slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 0, deaths: 0 };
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
        players: [player],
        ships: { 0: ship },
        planets: [PLANET],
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

function surfaceDist(): number {
    return PLANET.radius + SPACE_WAR_CONSTANTS.SHIP_RADIUS;
}

describe('checkPhotonCollisions', () => {
    it('damages the firing ship when its photon torpedo hits it', () => {
        const ship = makeShip({ x: 500, y: 500, shieldEnergy: 50 });
        const state = makeState(ship);
        state.planets = [];
        state.photons = [
            {
                id: 'photon-0',
                x: ship.x,
                y: ship.y,
                vx: 0,
                vy: 0,
                ownerId: ship.slotIndex,
                age: 10
            }
        ];
        const photonDamage = SPACE_WAR_CONSTANTS.BASE_PHASER_DAMAGE * SPACE_WAR_CONSTANTS.PHOTON_DAMAGE_MULTIPLIER;

        checkPhotonCollisions(state);

        expect(ship.shieldEnergy).toBeCloseTo(50 - photonDamage, 5);
        expect(state.photons).toHaveLength(0);
    });
});

describe('resolveShipPlanetContact', () => {
    it('ejects a ship placed inside a planet to the surface', () => {
        const ship = makeShip({ x: PLANET.x, y: PLANET.y });
        const state = makeState(ship);

        resolveShipPlanetContact(state, ship);

        const { dist } = wrappedDelta(ship.x, ship.y, PLANET.x, PLANET.y, state.worldWidth, state.worldHeight);
        expect(dist).toBeCloseTo(surfaceDist(), 5);
        expect(ship.alive).toBe(true);
    });

    it('destroys a ship on high-speed impact regardless of shields', () => {
        const ship = makeShip({
            x: PLANET.x - 50,
            y: PLANET.y,
            vx: SPACE_WAR_CONSTANTS.PLANET_IMPACT_DEATH_SPEED,
            vy: 0,
            shieldEnergy: 50
        });
        const state = makeState(ship);

        resolveShipPlanetContact(state, ship);

        expect(ship.alive).toBe(false);
        expect(state.players[0].deaths).toBe(1);
        expect(state.explosions).toHaveLength(1);
    });

    it('drains shields on slow contact without destroying the ship', () => {
        const ship = makeShip({
            x: PLANET.x - 10,
            y: PLANET.y,
            vx: 1,
            vy: 0,
            shieldEnergy: 50
        });
        const state = makeState(ship);
        const expectedDrain = SPACE_WAR_CONSTANTS.PLANET_SHIELD_DRAIN_PER_SEC * (SPACE_WAR_CONSTANTS.TICK_MS / 1000);

        resolveShipPlanetContact(state, ship);

        expect(ship.alive).toBe(true);
        expect(ship.shieldEnergy).toBeCloseTo(50 - expectedDrain, 5);
    });

    it('does not instantly destroy a ship skimming tangentially at high speed', () => {
        const ship = makeShip({
            x: PLANET.x,
            y: PLANET.y - surfaceDist() + 2,
            vx: SPACE_WAR_CONSTANTS.CONFIG.SHIP_MAX_SPEED.default,
            vy: 0,
            shieldEnergy: 50
        });
        const state = makeState(ship);

        resolveShipPlanetContact(state, ship);

        expect(ship.alive).toBe(true);
    });

    it('collectDamagingPlanetContacts reports surface contact while shields drain', () => {
        const ship = makeShip({
            x: PLANET.x - 10,
            y: PLANET.y,
            vx: 1,
            vy: 0,
            shieldEnergy: 50
        });
        const state = makeState(ship);

        const contacts = collectDamagingPlanetContacts(state);

        expect(contacts).toHaveLength(1);
        expect(contacts[0]!.shipSlotIndex).toBe(0);
        expect(contacts[0]!.contactX).toBeCloseTo(PLANET.x - PLANET.radius, 1);
        expect(contacts[0]!.contactY).toBeCloseTo(PLANET.y, 1);
    });

    it('collectDamagingPlanetContacts skips invulnerable ships', () => {
        const ship = makeShip({
            x: PLANET.x,
            y: PLANET.y,
            invulnerableTicks: 30
        });
        const state = makeState(ship);

        expect(collectDamagingPlanetContacts(state)).toHaveLength(0);
    });

    it('ejects invulnerable ships without draining shields', () => {
        const ship = makeShip({
            x: PLANET.x,
            y: PLANET.y,
            invulnerableTicks: 30,
            shieldEnergy: 50
        });
        const state = makeState(ship);

        resolveShipPlanetContact(state, ship);

        const { dist } = wrappedDelta(ship.x, ship.y, PLANET.x, PLANET.y, state.worldWidth, state.worldHeight);
        expect(dist).toBeCloseTo(surfaceDist(), 5);
        expect(ship.shieldEnergy).toBe(50);
        expect(ship.alive).toBe(true);
    });
});
