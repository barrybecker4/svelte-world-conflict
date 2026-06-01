import { describe, it, expect } from 'vitest';
import type { GameRecord, PendingImage } from './types';
import { createUnifiedPartyLayout, MAIN_THREAD_ID } from './party/partyLayout';
import {
    mergePendingImagesByThread,
    pendingSceneImageForSlot,
    setPendingSceneImage
} from './sceneImageState';
import { filterGameRecordForSlot } from './chat/chatVisibility';

function minimalGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'A', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#00f' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            party: createUnifiedPartyLayout([0, 1]),
            chatTail: []
        },
        createdAt: Date.now()
    };
}

function readyImage(url: string, threadId: string): PendingImage {
    return { prompt: 'scene', status: 'ready', url, threadId };
}

describe('sceneImageState', () => {
    it('stores one image per thread without overwriting others', () => {
        const game = minimalGame();
        setPendingSceneImage(game.dnd, 'thread-a', readyImage('https://example/a.jpeg', 'thread-a'));
        setPendingSceneImage(game.dnd, 'thread-b', readyImage('https://example/b.jpeg', 'thread-b'));

        expect(game.dnd.pendingImagesByThread?.['thread-a']?.url).toBe('https://example/a.jpeg');
        expect(game.dnd.pendingImagesByThread?.['thread-b']?.url).toBe('https://example/b.jpeg');
        expect(game.dnd.pendingImage).toBeUndefined();
    });

    it('migrates legacy pendingImage when reading', () => {
        const game = minimalGame();
        game.dnd.pendingImage = readyImage('https://example/legacy.jpeg', MAIN_THREAD_ID);

        expect(pendingSceneImageForSlot(game.dnd, 0)?.url).toBe('https://example/legacy.jpeg');
    });

    it('merge keeps both thread images', () => {
        const fresh = minimalGame();
        setPendingSceneImage(fresh.dnd, 'thread-a', readyImage('https://example/a.jpeg', 'thread-a'));

        const local = minimalGame();
        setPendingSceneImage(local.dnd, 'thread-b', readyImage('https://example/b.jpeg', 'thread-b'));

        const merged = mergePendingImagesByThread(fresh.dnd, local.dnd);
        expect(merged?.['thread-a']?.url).toBe('https://example/a.jpeg');
        expect(merged?.['thread-b']?.url).toBe('https://example/b.jpeg');
    });
});

describe('filterGameRecordForSlot scene images', () => {
    it('exposes only the active thread image for each slot', () => {
        const game = minimalGame();
        game.dnd.party = {
            groups: [
                {
                    id: 'g0',
                    memberSlots: [0],
                    threadId: 'thread-a',
                    visibleThreadIds: ['thread-a']
                },
                {
                    id: 'g1',
                    memberSlots: [1],
                    threadId: 'thread-b',
                    visibleThreadIds: ['thread-b']
                }
            ]
        };
        setPendingSceneImage(game.dnd, 'thread-a', readyImage('https://example/a.jpeg', 'thread-a'));
        setPendingSceneImage(game.dnd, 'thread-b', readyImage('https://example/b.jpeg', 'thread-b'));

        expect(filterGameRecordForSlot(game, 0).dnd.pendingImage?.url).toBe('https://example/a.jpeg');
        expect(filterGameRecordForSlot(game, 1).dnd.pendingImage?.url).toBe('https://example/b.jpeg');
    });
});
