import { describe, it, expect, vi } from 'vitest';
import { getGamePayload } from './getGameHandler';
import type { GameRecord } from '#lib/server/storage/types.js';

function pending(): GameRecord {
    return {
        gameId: 'sp-get',
        status: 'PENDING',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        players: [
            {
                slotIndex: 0,
                name: 'Host',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        pendingConfiguration: {
            playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
            settings: {}
        }
    };
}

function active(playMode: 'local' | 'room'): GameRecord {
    return {
        gameId: 'sp-get',
        status: 'ACTIVE',
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'AI',
        playMode,
        players: [
            {
                slotIndex: 0,
                name: 'Host',
                color: '#51B8FF',
                isAI: false,
                stealVolume: 0,
                ownDrained: 0
            }
        ],
        gameState: {
            gameId: 'sp-get',
            phase: 'playing',
            players: [],
            seats: [],
            actionSeq: 0,
            tick: 0,
            settings: {
                matchMinutes: 2,
                renderMethod: 'particle',
                powerRegenPerSec: 10,
                spawnSpeed: 3,
                viscosity: 0.35,
                maxParticles: 3500,
                gridN: 80
            },
            matchStartedAt: null,
            matchEndsAt: null,
            countdownEndsAt: null,
            winnerSlotIndices: [],
            fluid: { soupB64: '', occupancyB64: '', particleCount: 0 },
            sfxEvents: [],
            rngSeed: 1,
            rngState: 1
        }
    };
}

describe('getGamePayload', () => {
    it('returns not_found', async () => {
        const storage = { loadGame: vi.fn(async () => null), ensureRoomStarted: vi.fn() };
        expect(await getGamePayload('x', storage as never)).toEqual({ kind: 'not_found' });
    });

    it('returns PENDING shape', async () => {
        const storage = { loadGame: vi.fn(async () => pending()), ensureRoomStarted: vi.fn() };
        const result = await getGamePayload('sp-get', storage as never);
        expect(result.kind).toBe('ok');
        if (result.kind === 'ok') {
            expect(result.payload.status).toBe('PENDING');
            expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        }
    });

    it('skips room start for local ACTIVE', async () => {
        const storage = {
            loadGame: vi.fn(async () => active('local')),
            ensureRoomStarted: vi.fn()
        };
        const result = await getGamePayload('sp-get', storage as never);
        expect(result.kind).toBe('ok');
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        if (result.kind === 'ok' && result.payload.status !== 'PENDING') {
            expect(result.payload.playMode).toBe('local');
        }
    });

    it('ensures room for room ACTIVE', async () => {
        const roomGame = active('room');
        const storage = {
            loadGame: vi
                .fn()
                .mockResolvedValueOnce(roomGame)
                .mockResolvedValueOnce(roomGame),
            ensureRoomStarted: vi.fn(async () => true)
        };
        const result = await getGamePayload('sp-get', storage as never);
        expect(storage.ensureRoomStarted).toHaveBeenCalledWith('sp-get');
        expect(result.kind).toBe('ok');
    });

    it('throws when ACTIVE playMode is missing', async () => {
        const bad = active('local');
        delete bad.playMode;
        const storage = { loadGame: vi.fn(async () => bad), ensureRoomStarted: vi.fn() };
        await expect(getGamePayload('sp-get', storage as never)).rejects.toThrow(/missing playMode/);
    });
});
