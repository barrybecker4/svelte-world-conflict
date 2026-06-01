import { describe, expect, it } from 'vitest';
import type { DndGameState } from '../types';
import { getRecentObjectiveContext } from './objectiveContext';

function dndState(messages: DndGameState['chatTail']): DndGameState {
    return {
        scenarioId: 'sunless-citadel',
        sheets: {},
        log: { compressedSummary: '', recentEvents: [] },
        chatTail: messages
    };
}

describe('getRecentObjectiveContext', () => {
    it('returns empty string when chat tail is missing', () => {
        const dnd = dndState(undefined as unknown as DndGameState['chatTail']);
        dnd.chatTail = undefined;
        expect(getRecentObjectiveContext(dnd, 'main')).toBe('');
    });

    it('filters by thread and joins recent non-empty messages', () => {
        const dnd = dndState([
            { id: '1', t: 1, authorSlot: 0, kind: 'player', threadId: 'main', text: '  First clue  ' },
            { id: '2', t: 2, authorSlot: 'DM', kind: 'dm', threadId: 'side', text: 'Other thread' },
            { id: '3', t: 3, authorSlot: 0, kind: 'player', threadId: 'main', text: 'Second clue' },
            { id: '4', t: 4, authorSlot: 0, kind: 'player', threadId: 'main', text: '   ' }
        ]);
        expect(getRecentObjectiveContext(dnd, 'main')).toBe('First clue\n\nSecond clue');
    });

    it('limits to maxMessages most recent matches', () => {
        const tail = Array.from({ length: 20 }, (_, i) => ({
            id: String(i),
            t: i,
            authorSlot: 0 as const,
            kind: 'player' as const,
            threadId: 'main',
            text: `msg-${i}`
        }));
        const dnd = dndState(tail);
        expect(getRecentObjectiveContext(dnd, 'main', 3)).toBe('msg-17\n\nmsg-18\n\nmsg-19');
    });
});
