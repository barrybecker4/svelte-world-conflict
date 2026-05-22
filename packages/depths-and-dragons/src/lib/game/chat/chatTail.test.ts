import { describe, it, expect } from 'vitest';
import type { DndGameState } from '../types';
import { appendChatMessage } from './chatTail';
import { CHAT_TAIL_MAX } from '../constants';

function emptyState(): DndGameState {
    return {
        scenarioId: 'sunless-citadel',
        sheets: {},
        log: { compressedSummary: '', recentEvents: [] },
        chatTail: []
    };
}

describe('appendChatMessage', () => {
    it('appends messages in order', () => {
        const state = emptyState();
        appendChatMessage(state, {
            id: '1',
            t: 1,
            authorSlot: 0,
            kind: 'action',
            text: 'first',
            threadId: 'main'
        });
        appendChatMessage(state, {
            id: '2',
            t: 2,
            authorSlot: 0,
            kind: 'action',
            text: 'second',
            threadId: 'main'
        });
        expect(state.chatTail).toHaveLength(2);
        expect(state.chatTail[0]!.text).toBe('first');
        expect(state.chatTail[1]!.text).toBe('second');
    });

    it(`drops oldest messages beyond CHAT_TAIL_MAX (${CHAT_TAIL_MAX})`, () => {
        const state = emptyState();
        for (let i = 0; i < CHAT_TAIL_MAX + 5; i++) {
            appendChatMessage(state, {
                id: String(i),
                t: i,
                authorSlot: 0,
                kind: 'action',
                text: `msg-${i}`,
                threadId: 'main'
            });
        }
        expect(state.chatTail).toHaveLength(CHAT_TAIL_MAX);
        expect(state.chatTail[0]!.text).toBe('msg-5');
        expect(state.chatTail[state.chatTail.length - 1]!.text).toBe(
            `msg-${CHAT_TAIL_MAX + 4}`
        );
    });
});
