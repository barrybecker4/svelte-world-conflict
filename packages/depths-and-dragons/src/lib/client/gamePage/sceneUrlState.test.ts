import { describe, expect, it } from 'vitest';
import { applySceneUrlsPatch, rememberSceneImagePatch, syncLastSceneUrlsFromGame } from './sceneUrlState';
import type { GameRecord } from '@dnd/game-core/types';

function game(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt: 1,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            pendingImagesByThread: {
                main: { url: 'https://example.com/room.jpeg', prompt: 'room', status: 'ready' }
            }
        },
        createdAt: Date.now()
    };
}

describe('rememberSceneImagePatch', () => {
    it('stores url in both thread and last-scene maps', () => {
        const result = rememberSceneImagePatch({}, {}, 'https://example.com/a.jpeg', 'main');
        expect(result.sceneUrlsByThread.main).toBe('https://example.com/a.jpeg');
        expect(result.lastSceneUrlByThread.main).toBe('https://example.com/a.jpeg');
    });
});

describe('applySceneUrlsPatch', () => {
    it('does not overwrite existing thread urls', () => {
        const result = applySceneUrlsPatch(
            { main: 'https://example.com/existing.jpeg' },
            {},
            { main: 'https://example.com/new.jpeg', side: 'https://example.com/side.jpeg' },
            'test'
        );
        expect(result.sceneUrlsByThread.main).toBe('https://example.com/existing.jpeg');
        expect(result.sceneUrlsByThread.side).toBe('https://example.com/side.jpeg');
    });
});

describe('syncLastSceneUrlsFromGame', () => {
    it('adds pending thread images to last-scene map', () => {
        const result = syncLastSceneUrlsFromGame({}, game());
        expect(result.main).toBe('https://example.com/room.jpeg');
    });
});
