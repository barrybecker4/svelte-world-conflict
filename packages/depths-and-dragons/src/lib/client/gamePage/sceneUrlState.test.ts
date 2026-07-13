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
    it('does not overwrite equal-recency existing thread urls', () => {
        const result = applySceneUrlsPatch(
            { main: 'https://example.com/existing.jpeg' },
            {},
            { main: 'https://example.com/new.jpeg', side: 'https://example.com/side.jpeg' },
            'test'
        );
        expect(result.sceneUrlsByThread.main).toBe('https://example.com/existing.jpeg');
        expect(result.sceneUrlsByThread.side).toBe('https://example.com/side.jpeg');
    });

    it('upgrades cached thread art when a fresher room image arrives', () => {
        const result = applySceneUrlsPatch(
            { main: 'https://session.example/scene-images/g/100.jpeg' },
            { main: 'https://session.example/scene-images/g/100.jpeg' },
            { main: 'https://session.example/scene-images/g/200.jpeg' },
            'test'
        );
        expect(result.sceneUrlsByThread.main).toBe('https://session.example/scene-images/g/200.jpeg');
        expect(result.lastSceneUrlByThread.main).toBe('https://session.example/scene-images/g/200.jpeg');
    });

    it('does not regress cached art to the scenario cover', () => {
        const result = applySceneUrlsPatch(
            { main: 'https://session.example/scene-images/g/100.jpeg' },
            { main: 'https://session.example/scene-images/g/100.jpeg' },
            { main: '/scenarios/test.webp' },
            'test'
        );
        expect(result.sceneUrlsByThread.main).toBe('https://session.example/scene-images/g/100.jpeg');
        expect(result.lastSceneUrlByThread.main).toBe('https://session.example/scene-images/g/100.jpeg');
    });
});

describe('syncLastSceneUrlsFromGame', () => {
    it('adds pending thread images to last-scene map', () => {
        const result = syncLastSceneUrlsFromGame({}, game());
        expect(result.main).toBe('https://example.com/room.jpeg');
    });

    it('upgrades last-scene map when a fresher pending image arrives', () => {
        const g = game();
        g.dnd.pendingImagesByThread = {
            main: {
                url: 'https://session.example/scene-images/g/200.jpeg',
                prompt: 'next room',
                status: 'ready'
            }
        };
        const result = syncLastSceneUrlsFromGame(
            { main: 'https://session.example/scene-images/g/100.jpeg' },
            g
        );
        expect(result.main).toBe('https://session.example/scene-images/g/200.jpeg');
    });
});
