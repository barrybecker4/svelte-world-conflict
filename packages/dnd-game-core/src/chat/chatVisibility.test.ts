import { describe, it, expect } from 'vitest';
import type { GameRecord } from '../types';
import { createUnifiedPartyLayout } from '../party/partyLayout';
import { visibleChatForSlot, canSeeMessage, filterGameRecordForSlot } from './chatVisibility';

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

describe('chatVisibility', () => {
    it('shows only messages in visible threads for slot', () => {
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
        game.dnd.chatTail = [
            { id: '1', t: 1, authorSlot: 0, kind: 'speech', text: 'hi', threadId: 'thread-a' },
            { id: '2', t: 2, authorSlot: 1, kind: 'speech', text: 'secret', threadId: 'thread-b' }
        ];

        const visible0 = visibleChatForSlot(game, 0);
        expect(visible0).toHaveLength(1);
        expect(visible0[0]!.text).toBe('hi');

        expect(canSeeMessage(game, 0, game.dnd.chatTail[1]!)).toBe(false);
    });

    it('after merge, slot sees both former thread histories', () => {
        const game = minimalGame();
        game.dnd.party = {
            groups: [
                {
                    id: 'merged',
                    memberSlots: [0, 1],
                    threadId: 'thread-new',
                    visibleThreadIds: ['thread-a', 'thread-b', 'thread-new']
                }
            ]
        };
        game.dnd.chatTail = [
            { id: '1', t: 1, authorSlot: 0, kind: 'speech', text: 'a', threadId: 'thread-a' },
            { id: '2', t: 2, authorSlot: 1, kind: 'speech', text: 'b', threadId: 'thread-b' }
        ];

        expect(visibleChatForSlot(game, 0)).toHaveLength(2);
        expect(visibleChatForSlot(game, 1)).toHaveLength(2);
    });

    it('filterGameRecordForSlot keeps only roll theater batches for slot thread', () => {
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
        game.dnd.rollTheater = {
            batches: [
                { t: 1, threadId: 'thread-a', entries: [] },
                { t: 2, threadId: 'thread-b', entries: [] }
            ]
        };
        const filtered = filterGameRecordForSlot(game, 0);
        expect(filtered.dnd.rollTheater?.batches).toHaveLength(1);
        expect(filtered.dnd.rollTheater?.batches[0]?.threadId).toBe('thread-a');
    });
});
