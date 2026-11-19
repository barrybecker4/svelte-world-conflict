import { describe, expect, it } from 'vitest';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
import { collectNewShipExplosionSpawns, collectPhotonImpactSpawns } from './effectSpawns';

function minimalState(overrides: Partial<SpaceWarState> = {}): SpaceWarState {
    return {
        gameId: 'test',
        phase: 'playing',
        gameplaySettings: {
            planetCount: 2,
            worldWidth: 6000,
            worldHeight: 5000,
            gravityMultiplier: 1,
            phaserRange: 400,
            shipMaxSpeed: 8,
            shipThrustAccel: 0.35,
            respawnDelaySec: 5,
            matchMinutes: 10
        },
        countdownTicksRemaining: 0,
        matchTicksRemaining: 18000,
        worldWidth: 6000,
        worldHeight: 5000,
        players: [{ slotIndex: 0, name: 'A', color: '#ef4449', isAI: false, kills: 0, deaths: 0 }],
        ships: {
            0: {
                slotIndex: 0,
                x: 100,
                y: 100,
                angle: 0,
                vx: 0,
                vy: 0,
                weaponEnergy: 10,
                shieldEnergy: 50,
                weaponCapacity: 10,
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
                lastCloakEnergyTick: 0
            }
        },
        planets: [],
        photons: [],
        explosions: [],
        tick: 1,
        nextPhotonId: 1,
        nextExplosionId: 1,
        rngSeed: 'seed',
        rngState: null,
        actionSeq: 0,
        ...overrides
    };
}

describe('collectNewShipExplosionSpawns', () => {
    it('returns new explosions not seen before', () => {
        const prev = minimalState();
        const next = minimalState({
            explosions: [{ id: 'explosion-1', x: 100, y: 100, ticksRemaining: 20 }]
        });
        const seen = new Set<string>();
        const spawns = collectNewShipExplosionSpawns(prev, next, seen);
        expect(spawns).toHaveLength(1);
        expect(spawns[0]).toMatchObject({ x: 100, y: 100, color: '#ef4449' });
        expect(seen.has('explosion-1')).toBe(true);
    });

    it('skips already seen explosion ids', () => {
        const prev = minimalState({
            explosions: [{ id: 'explosion-1', x: 100, y: 100, ticksRemaining: 19 }]
        });
        const next = minimalState({
            explosions: [{ id: 'explosion-1', x: 100, y: 100, ticksRemaining: 18 }]
        });
        const seen = new Set(['explosion-1']);
        expect(collectNewShipExplosionSpawns(prev, next, seen)).toHaveLength(0);
    });
});

describe('collectPhotonImpactSpawns', () => {
    it('spawns impact when photon disappears without ship death', () => {
        const prev = minimalState({
            photons: [{ id: 'photon-1', x: 200, y: 300, vx: 1, vy: 0, ownerId: 0, age: 5 }]
        });
        const next = minimalState({ photons: [] });
        const spawns = collectPhotonImpactSpawns(prev, next);
        expect(spawns).toEqual([{ x: 200, y: 300 }]);
    });

    it('skips impact when photon kill also creates ship explosion', () => {
        const prev = minimalState({
            photons: [{ id: 'photon-1', x: 100, y: 100, vx: 1, vy: 0, ownerId: 1, age: 5 }]
        });
        const next = minimalState({
            photons: [],
            explosions: [{ id: 'explosion-1', x: 100, y: 100, ticksRemaining: 20 }]
        });
        expect(collectPhotonImpactSpawns(prev, next)).toHaveLength(0);
    });
});
