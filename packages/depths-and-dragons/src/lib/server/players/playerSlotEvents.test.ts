import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { handlePlayerSlotEvent, parsePlayerSlotEventRequest } from './playerSlotEvents';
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

describe('handlePlayerSlotEvent', () => {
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
