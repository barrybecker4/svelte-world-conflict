import { describe, expect, it } from 'vitest';
import { reduceWarfront } from './reduce';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontAction } from './types';

function createTestState(overrides?: Partial<WarfrontState>): WarfrontState {
    return {
        gameId: 'test',
        phase: 'playing',
        gameplaySettings: {
            arenaId: 'rivergate',
            fogOfWar: false,
            gameSpeed: 1,
            unitCap: 100,
            scorchedEarthFade: 'never',
            matchMode: 'ffa'
        },
        countdownTicksRemaining: 0,
        arena: {
            arenaId: 'rivergate',
            width: 1600,
            height: 1600,
            cols: 50,
            rows: 50,
            walkable: '',
            mines: [],
            spawns: [
                { x: 200, y: 200 },
                { x: 1400, y: 1400 }
            ]
        },
        players: [
            {
                slotIndex: 0,
                teamId: 0,
                name: 'Human',
                color: '#ff0000',
                isAI: false,
                eliminated: false,
                unitsBuilt: 10,
                unitsLost: 2,
                unitsKilled: 5,
                structuresBuilt: 3,
                structuresLost: 0,
                structuresKilled: 2
            },
            {
                slotIndex: 1,
                teamId: 1,
                name: 'AI',
                color: '#0000ff',
                isAI: true,
                eliminated: false,
                unitsBuilt: 8,
                unitsLost: 3,
                unitsKilled: 4,
                structuresBuilt: 2,
                structuresLost: 1,
                structuresKilled: 1
            }
        ],
        economies: {
            0: {
                mass: 100,
                energy: 200,
                massStorage: 600,
                energyStorage: 2000,
                massIncome: 5,
                energyIncome: 20,
                massDrain: 2,
                energyDrain: 10,
                stallFactor: 1
            },
            1: {
                mass: 150,
                energy: 300,
                massStorage: 600,
                energyStorage: 2000,
                massIncome: 6,
                energyIncome: 25,
                massDrain: 3,
                energyDrain: 15,
                stallFactor: 1
            }
        },
        research: {
            0: { unlocked: [], progress: {}, active: [] },
            1: { unlocked: [], progress: {}, active: [] }
        },
        units: {
            u1: {
                id: 'u1',
                owner: 0,
                type: 'tank',
                x: 300,
                y: 300,
                heading: 0,
                hp: 100,
                path: null,
                orders: [],
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0
            },
            u2: {
                id: 'u2',
                owner: 1,
                type: 'tank',
                x: 1300,
                y: 1300,
                heading: 0,
                hp: 100,
                path: null,
                orders: [],
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0
            }
        },
        structures: {
            s1: {
                id: 's1',
                owner: 0,
                type: 'hq',
                x: 200,
                y: 200,
                hp: 5000,
                buildProgress: 1,
                buildQueue: [],
                production: null,
                autoBuild: [],
                rallyX: null,
                rallyY: null,
                mineId: null,
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0,
                holdFire: false,
                heading: 0,
                blockedCells: [],
                shieldPool: 0,
                shieldQuietTicks: 0
            },
            s2: {
                id: 's2',
                owner: 1,
                type: 'hq',
                x: 1400,
                y: 1400,
                hp: 5000,
                buildProgress: 1,
                buildQueue: [],
                production: null,
                autoBuild: [],
                rallyX: null,
                rallyY: null,
                mineId: null,
                targetId: null,
                fireCooldown: 0,
                scanCooldown: 0,
                holdFire: false,
                heading: 0,
                blockedCells: [],
                shieldPool: 0,
                shieldQuietTicks: 0
            }
        },
        projectiles: [],
        tracers: [],
        explosions: [],
        tick: 100,
        nextEntityId: 100,
        rngSeed: 'test',
        rngState: null,
        actionSeq: 0,
        ...overrides
    };
}

describe('Warfront idle timeout', () => {
    it('should end game with idle_timeout reason', () => {
        const state = createTestState();
        const action: WarfrontAction = { type: 'idleTimeout' };

        reduceWarfront(state, action);

        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
    });

    it('should set winner when one commander remains', () => {
        const state = createTestState({
            players: [
                {
                    slotIndex: 0,
                    teamId: 0,
                    name: 'Human',
                    color: '#ff0000',
                    isAI: false,
                    eliminated: false,
                    unitsBuilt: 10,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                },
                {
                    slotIndex: 1,
                    teamId: 1,
                    name: 'AI',
                    color: '#0000ff',
                    isAI: true,
                    eliminated: true,
                    unitsBuilt: 0,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                }
            ]
        });
        const action: WarfrontAction = { type: 'idleTimeout' };

        reduceWarfront(state, action);

        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.winnerId).toBe(0);
        expect(state.winnerTeamId).toBe(0);
        expect(state.players[0]?.finishPlace).toBe(1);
    });

    it('should rank survivors by score when multiple commanders remain', () => {
        const state = createTestState({
            units: {
                u1: {
                    id: 'u1',
                    owner: 0,
                    type: 'tank',
                    x: 300,
                    y: 300,
                    heading: 0,
                    hp: 100,
                    path: null,
                    orders: [],
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0
                },
                u2: {
                    id: 'u2',
                    owner: 0,
                    type: 'scout',
                    x: 350,
                    y: 350,
                    heading: 0,
                    hp: 50,
                    path: null,
                    orders: [],
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0
                },
                u3: {
                    id: 'u3',
                    owner: 1,
                    type: 'tank',
                    x: 1300,
                    y: 1300,
                    heading: 0,
                    hp: 100,
                    path: null,
                    orders: [],
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0
                }
            },
            structures: {
                s1: {
                    id: 's1',
                    owner: 0,
                    type: 'hq',
                    x: 200,
                    y: 200,
                    hp: 5000,
                    buildProgress: 1,
                    buildQueue: [],
                    production: null,
                    autoBuild: [],
                    rallyX: null,
                    rallyY: null,
                    mineId: null,
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0,
                    holdFire: false,
                    heading: 0,
                    blockedCells: [],
                    shieldPool: 0,
                    shieldQuietTicks: 0
                },
                s2: {
                    id: 's2',
                    owner: 0,
                    type: 'factory',
                    x: 250,
                    y: 250,
                    hp: 1000,
                    buildProgress: 1,
                    buildQueue: [],
                    production: null,
                    autoBuild: [],
                    rallyX: null,
                    rallyY: null,
                    mineId: null,
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0,
                    holdFire: false,
                    heading: 0,
                    blockedCells: [],
                    shieldPool: 0,
                    shieldQuietTicks: 0
                },
                s3: {
                    id: 's3',
                    owner: 1,
                    type: 'hq',
                    x: 1400,
                    y: 1400,
                    hp: 5000,
                    buildProgress: 1,
                    buildQueue: [],
                    production: null,
                    autoBuild: [],
                    rallyX: null,
                    rallyY: null,
                    mineId: null,
                    targetId: null,
                    fireCooldown: 0,
                    scanCooldown: 0,
                    holdFire: false,
                    heading: 0,
                    blockedCells: [],
                    shieldPool: 0,
                    shieldQuietTicks: 0
                }
            }
        });
        const action: WarfrontAction = { type: 'idleTimeout' };

        reduceWarfront(state, action);

        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.winnerId).toBe(0);
        expect(state.winnerTeamId).toBe(0);
        expect(state.players[0]?.finishPlace).toBe(1);
    });

    it('should handle all eliminated players', () => {
        const state = createTestState({
            players: [
                {
                    slotIndex: 0,
                    teamId: 0,
                    name: 'Human1',
                    color: '#ff0000',
                    isAI: false,
                    eliminated: true,
                    unitsBuilt: 0,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                },
                {
                    slotIndex: 1,
                    teamId: 1,
                    name: 'Human2',
                    color: '#0000ff',
                    isAI: false,
                    eliminated: true,
                    unitsBuilt: 0,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                }
            ]
        });
        const action: WarfrontAction = { type: 'idleTimeout' };

        reduceWarfront(state, action);

        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.winnerId).toBeUndefined();
        expect(state.winnerTeamId).toBeUndefined();
    });

    it('should handle team mode with multiple survivors', () => {
        const state = createTestState({
            gameplaySettings: {
                arenaId: 'rivergate',
                fogOfWar: false,
                gameSpeed: 1,
                unitCap: 100,
                scorchedEarthFade: 'never',
                matchMode: 'teams'
            },
            players: [
                {
                    slotIndex: 0,
                    teamId: 0,
                    name: 'Human1',
                    color: '#ff0000',
                    isAI: false,
                    eliminated: false,
                    unitsBuilt: 5,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                },
                {
                    slotIndex: 1,
                    teamId: 0,
                    name: 'Human2',
                    color: '#ff6666',
                    isAI: false,
                    eliminated: false,
                    unitsBuilt: 3,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                },
                {
                    slotIndex: 2,
                    teamId: 1,
                    name: 'AI',
                    color: '#0000ff',
                    isAI: true,
                    eliminated: true,
                    unitsBuilt: 0,
                    unitsLost: 0,
                    unitsKilled: 0,
                    structuresBuilt: 0,
                    structuresLost: 0,
                    structuresKilled: 0
                }
            ]
        });
        const action: WarfrontAction = { type: 'idleTimeout' };

        reduceWarfront(state, action);

        expect(state.phase).toBe('finished');
        expect(state.endReason).toBe('idle_timeout');
        expect(state.winnerTeamId).toBe(0);
        expect(state.winnerId).toBeDefined();
        expect([0, 1]).toContain(state.winnerId);
    });
});
