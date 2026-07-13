import { describe, expect, it } from 'vitest';
import type { ExplorationMap, GameRecord } from '../types';
import {
    fallbackSceneImagePromptForRoomChange,
    partyRoomIdsBySlot,
    partyRoomsChanged,
    resolveSceneImagePrompt
} from './roomChangeImage';

function mapWithRooms(positions: Record<string, string>): ExplorationMap {
    return {
        locations: {
            hall: { id: 'hall', label: 'Torchlit Hall', x: 0, y: 0 },
            crypt: { id: 'crypt', label: 'Damp Crypt', x: 1, y: 0 }
        },
        connections: [],
        positions,
        exploredBySlot: { '0': Object.values(positions) }
    };
}

function gameAt(roomId: string): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 1,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            explorationMap: mapWithRooms({ '0': roomId })
        },
        createdAt: Date.now()
    };
}

describe('partyRoomsChanged', () => {
    it('detects a room move', () => {
        expect(partyRoomsChanged({ '0': 'hall' }, { '0': 'crypt' })).toBe(true);
    });

    it('returns false when rooms are unchanged', () => {
        expect(partyRoomsChanged({ '0': 'hall' }, { '0': 'hall' })).toBe(false);
    });
});

describe('partyRoomIdsBySlot', () => {
    it('reads mapped positions for present slots', () => {
        expect(partyRoomIdsBySlot(gameAt('crypt'), [0])).toEqual({ '0': 'crypt' });
    });
});

describe('resolveSceneImagePrompt', () => {
    it('prefers the narrative IMAGE prompt', () => {
        expect(
            resolveSceneImagePrompt({
                narrativePrompt: 'Custom composition',
                roomsChanged: true,
                game: gameAt('crypt'),
                anchorSlot: 0
            })
        ).toBe('Custom composition');
    });

    it('falls back when the party moved and the DM omitted IMAGE', () => {
        const prompt = resolveSceneImagePrompt({
            narrativePrompt: null,
            roomsChanged: true,
            game: gameAt('crypt'),
            anchorSlot: 0
        });
        expect(prompt).toContain('Damp Crypt');
        expect(prompt).toContain('Scene setting');
    });

    it('returns null when the party stayed put and there is no IMAGE tag', () => {
        expect(
            resolveSceneImagePrompt({
                narrativePrompt: null,
                roomsChanged: false,
                game: gameAt('hall'),
                anchorSlot: 0
            })
        ).toBeNull();
    });
});

describe('fallbackSceneImagePromptForRoomChange', () => {
    it('includes the room label', () => {
        expect(fallbackSceneImagePromptForRoomChange(gameAt('hall'), 0)).toContain('Torchlit Hall');
    });
});
