import { describe, it, expect } from 'vitest';
import type { ChatMessage, GameRecord } from '../types';
import { createUnifiedPartyLayout } from '../party/partyLayout';
import { applyPartyLayoutFromPlan } from '../turn/applyPlayerBeatPlan';
import { parseBookkeepingDiff } from './bookkeeping';
import { shouldApplyPartyRegroupFromBookkeeping } from './partyRegroupBookkeeping';
import { applyBookkeepingDiff } from '../sheet/sheetUpdates';

function minimalGame(): GameRecord {
    return {
        gameId: 'g',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'K', color: '#f00' },
            { slotIndex: 1, name: 'B', color: '#0f0' }
        ],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {
                '0': {
                    id: 's0',
                    ownerSlot: 0,
                    name: 'Karlach',
                    class: 'Barbarian',
                    race: 'Tiefling',
                    gender: 'Female',
                    level: 1,
                    hp: { current: 10, max: 10 },
                    ac: 14,
                    abilities: { STR: 14, DEX: 10, CON: 12, INT: 10, WIS: 10, CHA: 10 },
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
                    name: 'Blibi',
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
            party: createUnifiedPartyLayout([0, 1])
        },
        createdAt: Date.now()
    };
}

function splitBeatPlan() {
    return {
        movement: { status: 'none' as const },
        rolls: [],
        partyLayout: {
            split: {
                groups: [
                    { sheetIds: ['0'], actionText: 'Karlach goes east' },
                    { sheetIds: ['1'], actionText: 'Blibi goes west' }
                ]
            }
        }
    };
}

describe('partyRegroupBookkeeping', () => {
    it('regroups from bookkeeping when player help-fight authorizes reunion', () => {
        const game = minimalGame();
        const batch: ChatMessage[] = [
            {
                id: 'a',
                t: 1,
                authorSlot: 1,
                kind: 'action',
                text: 'Help fight the skeletons',
                threadId: 'split-b'
            }
        ];
        applyPartyLayoutFromPlan(game, splitBeatPlan(), [
            {
                id: 'split',
                t: 0,
                authorSlot: 0,
                kind: 'action',
                text: 'Karlach goes east while Blibi goes west',
                threadId: 'main'
            }
        ]);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        expect(shouldApplyPartyRegroupFromBookkeeping(diff, { movement: { status: 'none' }, rolls: [] }, game, batch)).toBe(
            true
        );

        applyBookkeepingDiff(game, diff, Date.now(), game.dnd.party!.groups[0]!.threadId, {
            narrative: 'Fifi strides back to Karlach.',
            playerTurns: 'Help fight the skeletons',
            userBatch: batch
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('does not regroup without beat-plan authorization', () => {
        const game = minimalGame();
        const batch: ChatMessage[] = [
            {
                id: 'a',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Karlach goes east while Blibi goes west',
                threadId: 'main'
            }
        ];
        applyPartyLayoutFromPlan(game, splitBeatPlan(), batch);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        expect(
            shouldApplyPartyRegroupFromBookkeeping(diff, { movement: { status: 'none' }, rolls: [] }, game)
        ).toBe(false);

        applyBookkeepingDiff(game, diff, Date.now(), game.dnd.party!.groups[0]!.threadId, {
            narrative: 'Karlach and Blibi meet back at the fork.',
            playerTurns: 'We regroup at the fork.'
        });
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('regroups when beat plan authorized partyRegroup', () => {
        const game = minimalGame();
        applyPartyLayoutFromPlan(game, splitBeatPlan(), [
            {
                id: 'a',
                t: 1,
                authorSlot: 0,
                kind: 'action',
                text: 'Karlach goes east while Blibi goes west',
                threadId: 'main'
            }
        ]);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const beatPlan = {
            movement: { status: 'none' as const },
            rolls: [],
            partyLayout: { regroup: true }
        };
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            partyRegroup: true
        })!;
        expect(shouldApplyPartyRegroupFromBookkeeping(diff, beatPlan, game)).toBe(true);

        applyBookkeepingDiff(game, diff, Date.now(), 'main', {
            narrative: 'Karlach and Blibi meet back at the fork.',
            playerTurns: 'We regroup at the fork.',
            beatPlan
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
    });
});
