import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { mergeChatTails, mergeWorkerStateIntoGame } from './gameStateClient';

function msg(id: string, t: number, text: string): ChatMessage {
    return { id, t, authorSlot: 0, kind: 'speech', text };
}

function minimalGame(chatTail: ChatMessage[]): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00' }],
        dnd: {
            scenarioId: 's',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail
        },
        createdAt: 0,
        lastUpdateAt: 100
    };
}

describe('mergeChatTails', () => {
    it('keeps local messages missing from fresh', () => {
        const fresh = [msg('a', 1, 'old')];
        const local = [msg('a', 1, 'old'), msg('b', 2, 'dm reply')];
        expect(mergeChatTails(fresh, local)).toHaveLength(2);
    });
});

describe('mergeWorkerStateIntoGame', () => {
    it('prefers local chat tail union', () => {
        const fresh = minimalGame([msg('a', 1, 'x')]);
        const local = minimalGame([msg('a', 1, 'x'), msg('dm', 2, 'narrative')]);
        local.lastUpdateAt = 50;
        const merged = mergeWorkerStateIntoGame(fresh, local);
        expect(merged.dnd.chatTail).toHaveLength(2);
        expect(merged.lastUpdateAt).toBe(100);
    });
});
