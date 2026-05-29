import { describe, expect, it } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { createUnifiedPartyLayout } from './partyLayout';
import { layoutFromPartition } from './partyLayoutFromText';
import { playerBatchImpliesPartyRegroup } from './partyRegroupIntent';

function splitGame(): GameRecord {
    return {
        gameId: 'regroup-intent',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Bar', color: '#f00' },
            { slotIndex: 1, name: 'Fifi', color: '#0f0' }
        ],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Bar',
                    class: 'Fighter',
                    race: 'Human',
                    gender: 'Male',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 16,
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
                },
                '1': {
                    id: 's1',
                    ownerSlot: 1,
                    name: 'Fifi',
                    class: 'Wizard',
                    race: 'Gnome',
                    gender: 'Female',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 12,
                    abilities: { STR: 8, DEX: 12, CON: 10, INT: 16, WIS: 10, CHA: 10 },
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
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            party: layoutFromPartition([0, 1], [[0], [1]])
        }
    };
}

function action(slot: number, text: string): ChatMessage {
    return {
        id: `m-${slot}`,
        t: Date.now(),
        authorSlot: slot,
        kind: 'action',
        text,
        threadId: 'thread-b'
    };
}

describe('playerBatchImpliesPartyRegroup', () => {
    it('detects help fight as reuniting', () => {
        const game = splitGame();
        expect(playerBatchImpliesPartyRegroup(game, [action(1, 'Help fight the skeletons')])).toBe(
            true
        );
    });

    it('is false when the party is unified', () => {
        const game = splitGame();
        game.dnd.party = createUnifiedPartyLayout([0, 1]);
        expect(playerBatchImpliesPartyRegroup(game, [action(1, 'Help fight the skeletons')])).toBe(
            false
        );
    });

    it('is false for unrelated split actions', () => {
        const game = splitGame();
        expect(playerBatchImpliesPartyRegroup(game, [action(0, 'Bar goes east')])).toBe(false);
    });
});
