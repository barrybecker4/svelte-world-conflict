import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { GameRecord } from '$lib/server/storage/types';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';

vi.mock('$lib/game/simulation/tick', () => ({ simulateTick: vi.fn() }));
vi.mock('$lib/server/ai/TankAI', () => ({ processTankAI: vi.fn() }));

import { processGameTick } from './GameTickProcessor';

function makeActiveRecord(overrides: Partial<GameRecord['gameState']> = {}): GameRecord {
    const now = Date.now();
    return {
        gameId: 'tb-tick-test',
        status: 'ACTIVE',
        players: [{ slotIndex: 0, name: 'P1', color: '#fff', isAI: false }],
        createdAt: now,
        lastUpdateAt: now,
        gameType: 'MULTIPLAYER',
        gameState: {
            gameId: 'tb-tick-test',
            phase: 'playing',
            gameplaySettings: { bulletDamage: 10, tankSpeed: 7, bulletSpeed: 20 },
            mapId: 'arena-classic',
            arenaWidth: 800,
            arenaHeight: 600,
            players: [{ slotIndex: 0, name: 'P1', color: '#fff', isAI: false }],
            tanks: {
                0: {
                    slotIndex: 0, x: 100, y: 100, angle: 0, vx: 0, vy: 0,
                    health: 100, maxHealth: 100, alive: true,
                    input: { rotateLeft: false, rotateRight: false, thrustForward: false, thrustReverse: false, fire: false },
                    hasActiveBullet: false, firePressed: false
                }
            },
            walls: [], bullets: [], eliminated: [],
            tick: 1,
            lastTickAt: now - TANK_BATTLE_CONSTANTS.TICK_MS - 1,
            nextBulletId: 1,
            ...overrides
        }
    };
}

describe('processGameTick', () => {
    beforeEach(() => vi.clearAllMocks());

    it('returns false when there is no gameState', () => {
        const record: GameRecord = {
            gameId: 'x', status: 'ACTIVE', players: [],
            createdAt: Date.now(), lastUpdateAt: Date.now(), gameType: 'MULTIPLAYER'
        };
        expect(processGameTick(record, Date.now())).toBe(false);
    });

    it('returns false when status is not ACTIVE', () => {
        const record = makeActiveRecord();
        record.status = 'COMPLETED';
        expect(processGameTick(record, Date.now())).toBe(false);
    });

    it('returns false when phase is finished', () => {
        const record = makeActiveRecord({ phase: 'finished' });
        expect(processGameTick(record, Date.now())).toBe(false);
    });

    it('returns false when not enough time has elapsed for a tick', () => {
        const record = makeActiveRecord();
        record.gameState!.lastTickAt = Date.now();
        expect(processGameTick(record, Date.now())).toBe(false);
    });

    it('returns true and calls simulateTick when a tick is due', async () => {
        const { simulateTick } = await import('$lib/game/simulation/tick');
        const record = makeActiveRecord();
        const now = record.gameState!.lastTickAt + TANK_BATTLE_CONSTANTS.TICK_MS + 1;

        const result = processGameTick(record, now);

        expect(result).toBe(true);
        expect(simulateTick).toHaveBeenCalledOnce();
    });

    it('caps tick runs at 10 even when many ticks are overdue', async () => {
        const { simulateTick } = await import('$lib/game/simulation/tick');
        const record = makeActiveRecord();
        record.gameState!.lastTickAt = Date.now() - TANK_BATTLE_CONSTANTS.TICK_MS * 100;

        processGameTick(record, Date.now());

        expect(simulateTick).toHaveBeenCalledTimes(10);
    });

    it('marks record as COMPLETED when game phase becomes finished during ticks', async () => {
        const { simulateTick } = await import('$lib/game/simulation/tick');
        (simulateTick as ReturnType<typeof vi.fn>).mockImplementation((state: { phase: string }) => {
            state.phase = 'finished';
        });

        const record = makeActiveRecord();
        processGameTick(record, Date.now() + TANK_BATTLE_CONSTANTS.TICK_MS + 1);

        expect(record.status).toBe('COMPLETED');
    });
});
