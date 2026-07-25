import { describe, expect, it } from 'vitest';
import { explorationMapLayoutChanged, mergeSceneUrlPatch, pickForwardMapState } from './pickForwardMapState';
import type { ExplorationMap, GameRecord } from '@dnd/game-core/types';

function mapAt(roomId: string, explored: string[] = [roomId]): ExplorationMap {
    return {
        locations: { [roomId]: { id: roomId, label: roomId, x: 0, y: 0 } },
        connections: [],
        positions: { '0': roomId },
        exploredBySlot: { '0': explored }
    };
}

function gameRecord(map?: ExplorationMap, lastUpdateAt = 1000): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            explorationMap: map
        },
        createdAt: Date.now()
    };
}

describe('mergeSceneUrlPatch', () => {
    it('adds missing thread urls without overwriting equal-recency existing art', () => {
        expect(
            mergeSceneUrlPatch(
                { main: 'https://example.com/crypt.jpeg' },
                { main: 'https://example.com/entrance.jpeg', side: 'https://example.com/side.jpeg' }
            )
        ).toEqual({
            main: 'https://example.com/crypt.jpeg',
            side: 'https://example.com/side.jpeg'
        });
    });

    it('skips empty patch urls', () => {
        expect(mergeSceneUrlPatch({ main: 'https://example.com/a.jpeg' }, { main: '  ' })).toEqual({
            main: 'https://example.com/a.jpeg'
        });
    });

    it('upgrades to fresher generated scene art for the same thread', () => {
        expect(
            mergeSceneUrlPatch(
                { main: 'https://session.example/scene-images/g/100.jpeg' },
                { main: 'https://session.example/scene-images/g/200.jpeg' },
                '/scenarios/test.webp'
            )
        ).toEqual({
            main: 'https://session.example/scene-images/g/200.jpeg'
        });
    });

    it('does not regress to the scenario cover', () => {
        expect(
            mergeSceneUrlPatch(
                { main: 'https://session.example/scene-images/g/100.jpeg' },
                { main: '/scenarios/test.webp' },
                '/scenarios/test.webp'
            )
        ).toEqual({
            main: 'https://session.example/scene-images/g/100.jpeg'
        });
    });
});

describe('explorationMapLayoutChanged', () => {
    it('detects position changes', () => {
        const prev = mapAt('room-a');
        const incoming = mapAt('room-b');
        expect(explorationMapLayoutChanged(prev, incoming)).toBe(true);
    });

    it('returns false for identical maps', () => {
        const map = mapAt('room-a');
        expect(explorationMapLayoutChanged(map, map)).toBe(false);
    });
});

function sunlessGameRecord(
    activeLevelId: string,
    roomId: string,
    blueprintLevelId: string,
    lastUpdateAt: number
): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'Alice', color: '#f00' }],
        lastUpdateAt,
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            campaignLevels: { activeLevelId, mode: 'blueprint', levelsById: {} },
            explorationMap: {
                blueprintLevelId,
                locations: { [roomId]: { id: roomId, label: roomId, x: 0, y: 0 } },
                connections: [],
                positions: { '0': roomId },
                exploredBySlot: { '0': [roomId] }
            }
        },
        createdAt: Date.now()
    };
}

describe('pickForwardMapState', () => {
    it('prefers deeper exploration over stale entrance snapshot', () => {
        const entrance = mapAt('entrance', ['entrance']);
        const crypt = mapAt('crypt', ['entrance', 'crypt']);
        const prev = gameRecord(crypt, 2000);
        const incoming = gameRecord(entrance, 3000);
        const picked = pickForwardMapState(prev, incoming, 0, true);
        expect(picked.explorationMap?.positions['0']).toBe('crypt');
    });

    it('accepts ascending to a shallower blueprint level when server state is newer', () => {
        const prev = sunlessGameRecord('citadel_l1', 'entry-chamber', 'citadel_l1', 2000);
        const incoming = sunlessGameRecord('ravine_approach', 'ravine-stairs', 'ravine_approach', 3000);
        const picked = pickForwardMapState(prev, incoming, 0, true);
        expect(picked.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(picked.explorationMap?.positions['0']).toBe('ravine-stairs');
        expect(picked.explorationMap?.blueprintLevelId).toBe('ravine_approach');
    });

    it('accepts ascent from an out-of-order worker snapshot with an older timestamp', () => {
        const prev = sunlessGameRecord('citadel_l1', 'entry-chamber', 'citadel_l1', 3000);
        const incoming = sunlessGameRecord('ravine_approach', 'ravine-stairs', 'ravine_approach', 2000);
        const picked = pickForwardMapState(prev, incoming, 0, false);
        expect(picked.campaignLevels?.activeLevelId).toBe('ravine_approach');
        expect(picked.explorationMap?.positions['0']).toBe('ravine-stairs');
    });
});
