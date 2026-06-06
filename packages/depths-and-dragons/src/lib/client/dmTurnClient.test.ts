import { describe, it, expect } from 'vitest';
import {
    findNewDmSystemMessage,
    incomingChatTailCaughtUp,
    isDmTurnInProgress,
    mergeChatTailDuringDmTurn,
    mergeChatTailWithPendingLocalDm,
    pendingLocalDmMessages
} from './dmTurnClient';
import type { ChatMessage } from '@dnd/game-core/types';

function msg(partial: Partial<ChatMessage> & Pick<ChatMessage, 'id' | 'text'>): ChatMessage {
    return {
        t: 0,
        authorSlot: 'DM',
        kind: 'system',
        ...partial
    };
}

describe('isDmTurnInProgress', () => {
    it('is true for queued, preparing, writing, and committing', () => {
        expect(isDmTurnInProgress('queued')).toBe(true);
        expect(isDmTurnInProgress('preparing')).toBe(true);
        expect(isDmTurnInProgress('writing')).toBe(true);
        expect(isDmTurnInProgress('committing')).toBe(true);
    });

    it('is false for idle and error', () => {
        expect(isDmTurnInProgress('idle')).toBe(false);
        expect(isDmTurnInProgress('error')).toBe(false);
    });
});

describe('findNewDmSystemMessage', () => {
    it('returns new DM system message by id', () => {
        const prev = [msg({ id: 'a', text: 'old' })];
        const next = [
            ...prev,
            msg({ id: 'b', text: 'The door opens.' })
        ];
        expect(findNewDmSystemMessage(prev, next)?.id).toBe('b');
    });

    it('ignores non-system DM lines', () => {
        const prev: ChatMessage[] = [];
        const next = [msg({ id: 'x', kind: 'speech', text: 'Hello' })];
        expect(findNewDmSystemMessage(prev, next)).toBeNull();
    });
});

describe('pendingLocalDmMessages', () => {
    it('finds local DM system messages missing from the incoming tail', () => {
        const player: ChatMessage = {
            id: 'p1',
            t: 1,
            authorSlot: 0,
            kind: 'speech',
            text: 'I look around.'
        };
        const dm = msg({ id: 'dm1', text: 'You see a cave.' });
        expect(pendingLocalDmMessages([player, dm], [player])).toEqual([dm]);
    });
});

describe('incomingChatTailCaughtUp', () => {
    it('is false while local DM messages are still pending', () => {
        const dm = msg({ id: 'dm1', text: 'You see a cave.' });
        expect(incomingChatTailCaughtUp([dm], [])).toBe(false);
        expect(incomingChatTailCaughtUp([dm], [dm])).toBe(true);
    });
});

describe('mergeChatTailWithPendingLocalDm', () => {
    it('appends pending local DM messages after the incoming tail', () => {
        const player: ChatMessage = {
            id: 'p1',
            t: 1,
            authorSlot: 0,
            kind: 'speech',
            text: 'I look around.'
        };
        const dm = msg({ id: 'dm1', text: 'You see a cave.' });
        expect(mergeChatTailWithPendingLocalDm([player, dm], [player])).toEqual([player, dm]);
    });
});

describe('mergeChatTailDuringDmTurn', () => {
    it('keeps longer local tail until server has new DM message', () => {
        const player: ChatMessage = {
            id: 'p1',
            t: 1,
            authorSlot: 0,
            kind: 'speech',
            text: 'I look around.'
        };
        const prev = [player];
        const next: ChatMessage[] = [];
        expect(mergeChatTailDuringDmTurn(prev, next)).toEqual(prev);
    });

    it('adopts server tail when a new DM system message appears', () => {
        const player: ChatMessage = {
            id: 'p1',
            t: 1,
            authorSlot: 0,
            kind: 'speech',
            text: 'I look around.'
        };
        const dm = msg({ id: 'dm1', text: 'You see a cave.' });
        const prev = [player];
        const next = [player, dm];
        expect(mergeChatTailDuringDmTurn(prev, next)).toEqual(next);
    });
});
