import { describe, expect, it } from 'vitest';
import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import type { ShipState, SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { tryFirePhaser } from '#lib/game/simulation/combat.js';
import { checkPhotonCollisions, resolveShipPlanetContact } from '#lib/game/simulation/collisions.js';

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
            planetCount: 0,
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
        players: [
            { slotIndex: 0, name: 'Player 0', color: '#ff0000', isAI: false, kills: 0, deaths: 0 },
            { slotIndex: 1, name: 'Player 1', color: '#00ff00', isAI: false, kills: 0, deaths: 0 }
        ],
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

describe('Kill attribution', () => {
    it('credits kills when phaser destroys a ship', () => {
        const attacker = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0, weaponEnergy: 50 });
        const victim = makeShip({ slotIndex: 1, x: 100, y: 0, shieldEnergy: 5 });
        const state = makeState({ 0: attacker, 1: victim });

        expect(state.players[0].kills).toBe(0);
        expect(state.players[1].deaths).toBe(0);
        expect(victim.alive).toBe(true);

        tryFirePhaser(state, attacker);

        expect(victim.alive).toBe(false);
        expect(state.players[0].kills).toBe(1);
        expect(state.players[1].deaths).toBe(1);
    });

    it('does not credit kills when phaser damages but does not destroy', () => {
        const attacker = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0, weaponEnergy: 50 });
        const victim = makeShip({ slotIndex: 1, x: 100, y: 0, shieldEnergy: 50 });
        const state = makeState({ 0: attacker, 1: victim });

        expect(state.players[0].kills).toBe(0);
        expect(state.players[1].deaths).toBe(0);
        expect(victim.alive).toBe(true);

        tryFirePhaser(state, attacker);

        expect(victim.alive).toBe(true);
        expect(victim.shieldEnergy).toBeLessThan(50);
        expect(state.players[0].kills).toBe(0);
        expect(state.players[1].deaths).toBe(0);
    });

    it('credits kills when photon destroys a ship', () => {
        const attacker = makeShip({ slotIndex: 0, x: 0, y: 0, angle: 0, weaponEnergy: 50 });
        const victim = makeShip({ slotIndex: 1, x: 100, y: 0, shieldEnergy: 10 });
        const state = makeState({ 0: attacker, 1: victim });

        state.photons = [
            {
                id: 'photon-1',
                x: 90,
                y: 0,
                vx: 6,
                vy: 0,
                ownerId: 0,
                age: 10
            }
        ];

        expect(state.players[0].kills).toBe(0);
        expect(state.players[1].deaths).toBe(0);
        expect(victim.alive).toBe(true);

        checkPhotonCollisions(state);

        expect(victim.alive).toBe(false);
        expect(state.players[0].kills).toBe(1);
        expect(state.players[1].deaths).toBe(1);
        expect(state.photons.length).toBe(0);
    });
});
