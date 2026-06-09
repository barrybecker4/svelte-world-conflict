import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import {
    handlePlayerSlotEvent,
    parsePlayerSlotEventRequest,
    shouldProcessPlayerSlotEvent
} from './playerSlotEvents';
import { VersionConflictError } from '../storage/GameStorage';
import type { GameStorage } from '../storage/GameStorage';

function activeGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Host', color: '#f00' }],
        connectedSlots: { '0': true },
        connectedAt: { '0': Date.now() },
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt: 1000
    };
}

describe('parsePlayerSlotEventRequest', () => {
    it('parses presence events', () => {
        expect(parsePlayerSlotEventRequest({ playerId: '0', type: 'presence' })).toEqual({
            type: 'presence',
            slot: 0
        });
    });

    it('returns null for unknown events', () => {
        expect(parsePlayerSlotEventRequest({ playerId: '0', type: 'chat' })).toBeNull();
    });
});

describe('shouldProcessPlayerSlotEvent', () => {
    it('rejects PENDING games', () => {
        const game = activeGame();
        game.status = 'PENDING';
        expect(shouldProcessPlayerSlotEvent(game, 0)).toBe(false);
    });
});

describe('handlePlayerSlotEvent', () => {
    it('retries disconnect on version conflict', async () => {
        const game = activeGame();
        const fresh = activeGame();
        fresh.lastUpdateAt = 2000;
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError('dnd-test', 'conflict'))
            .mockResolvedValueOnce(undefined);
        const getGame = vi.fn().mockResolvedValue(fresh);
        const storage = { saveGame, getGame } as unknown as GameStorage;

        const result = await handlePlayerSlotEvent(storage, 'dnd-test', game, {
            type: 'disconnect',
            slot: 0
        });

        expect(result.ok).toBe(true);
        if (result.ok) expect(result.notify).toBe(true);
        expect(saveGame).toHaveBeenCalledTimes(2);
    });

    it('updates presence without notifying', async () => {
        const game = activeGame();
        const saveGame = vi.fn().mockResolvedValue(undefined);
        const storage = { saveGame } as unknown as GameStorage;
        const result = await handlePlayerSlotEvent(storage, 'dnd-test', game, {
            type: 'presence',
            slot: 0
        });
        expect(result.ok).toBe(true);
        if (result.ok) expect(result.notify).toBe(false);
        expect(saveGame).toHaveBeenCalledOnce();
    });
});
