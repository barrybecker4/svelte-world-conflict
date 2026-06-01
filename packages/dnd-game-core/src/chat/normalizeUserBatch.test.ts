import { describe, expect, it } from 'vitest';
import { normalizeUserBatchForDmTurn } from './normalizeUserBatch';
import type { ChatMessage, GameRecord } from '../types';
import { MAIN_THREAD_ID } from '../party/partyLayout';

function msg(slot: number, text: string, t: number): ChatMessage {
    return { id: String(t), t, authorSlot: slot, kind: 'action', text, threadId: MAIN_THREAD_ID };
}

function threePlayerGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const base: GameRecord = {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [
            { slotIndex: 0, name: 'Barritha', color: '#f00' },
            { slotIndex: 1, name: 'Samantha', color: '#00f' },
            { slotIndex: 2, name: 'Withers', color: '#0f0' },
            { slotIndex: 3, name: '', color: '#999' }
        ],
        connectedSlots: { '0': true, '1': true, '2': true },
        dnd: {
            scenarioId: 'test',
            sheets: {
                '0': sheet(0, 'Barritha', 'Monk'),
                '1': sheet(1, 'Samantha', 'Rogue'),
                '2': sheet(2, 'Withers', 'Cleric')
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: {
                groups: [
                    {
                        id: 'main',
                        memberSlots: [0, 1, 2],
                        threadId: MAIN_THREAD_ID,
                        visibleThreadIds: [MAIN_THREAD_ID]
                    }
                ]
            }
        },
        createdAt: Date.now()
    };
    return { ...base, ...overrides, dnd: { ...base.dnd, ...(overrides.dnd ?? {}) } };
}

function sheet(slot: number, name: string, cls: string) {
    return {
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name,
        class: cls,
        race: slot === 1 ? 'Halfling' : slot === 2 ? 'Half-Orc' : 'Human',
        gender: 'Female' as const,
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        inventory: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: ''
    };
}

describe('normalizeUserBatchForDmTurn', () => {
    it('keeps one message per character when reconnect duplicates slots', () => {
        const game = threePlayerGame();
        const batch = [
            msg(1, 'What do you do next?', 1),
            msg(2, 'What do you do next?', 2),
            msg(3, 'What do you do next?', 3),
            msg(2, 'What do you do next?', 4),
            msg(0, 'What do you do next?', 5)
        ];
        const normalized = normalizeUserBatchForDmTurn(game, batch, MAIN_THREAD_ID);
        expect(normalized.map((m) => m.authorSlot).sort()).toEqual([0, 1, 2]);
    });

    it('prefers the connected slot when the same character appears twice', () => {
        const game = threePlayerGame({
            connectedSlots: { '0': true, '1': true, '2': true, '3': true },
            dnd: {
                scenarioId: 'test',
                sheets: {
                    '0': sheet(0, 'Barritha', 'Monk'),
                    '1': sheet(1, 'Samantha', 'Rogue'),
                    '2': sheet(2, 'Withers', 'Cleric'),
                    '3': { ...sheet(3, 'Withers', 'Cleric'), ownerSlot: 2 }
                },
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: [],
                party: threePlayerGame().dnd.party
            },
            players: [
                { slotIndex: 0, name: 'Barritha', color: '#f00' },
                { slotIndex: 1, name: 'Samantha', color: '#00f' },
                { slotIndex: 2, name: 'Withers', color: '#0f0' },
                { slotIndex: 3, name: 'Withers', color: '#999' }
            ]
        });
        const batch = [msg(2, 'From slot 2', 1), msg(3, 'From slot 3', 2)];
        const normalized = normalizeUserBatchForDmTurn(game, batch, MAIN_THREAD_ID);
        expect(normalized).toHaveLength(1);
        expect(normalized[0]?.authorSlot).toBe(2);
        expect(normalized[0]?.text).toBe('From slot 2');
    });

    it('drops messages from empty seats and wrong threads', () => {
        const game = threePlayerGame();
        const batch = [msg(3, 'ghost', 1), msg(1, 'real', 2)];
        const normalized = normalizeUserBatchForDmTurn(game, batch, MAIN_THREAD_ID);
        expect(normalized.map((m) => m.authorSlot)).toEqual([1]);
    });
});
