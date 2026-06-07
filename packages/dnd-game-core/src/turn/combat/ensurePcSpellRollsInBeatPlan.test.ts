import { describe, expect, it } from 'vitest';
import type { GameRecord } from '../../types';
import { ensurePcSpellRollsInBeatPlan, slotsWithSpellIntent } from './ensurePcSpellRollsInBeatPlan';

function spellCombatGame(): GameRecord {
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 3,
        players: [
            { slotIndex: 0, name: 'Barry', color: '#f00' },
            { slotIndex: 1, name: 'fifi', color: '#00f' },
            { slotIndex: 2, name: 'foofoo', color: '#0f0' }
        ],
        dnd: {
            scenarioId: 'test',
            sheets: {
                '2': {
                    id: 'sheet-2',
                    ownerSlot: 2,
                    name: 'foofoo',
                    class: 'Wizard',
                    race: 'Human',
                    gender: 'Female',
                    level: 1,
                    hp: { current: 8, max: 8 },
                    ac: 12,
                    abilities: { STR: 8, DEX: 14, CON: 12, INT: 16, WIS: 10, CHA: 10 },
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
            explorationMap: {
                locations: { cave: { id: 'cave', label: 'Cave', x: 0, y: 0 } },
                connections: [],
                positions: { '0': 'cave', '1': 'cave', '2': 'cave' },
                exploredBySlot: { '0': ['cave'] },
                presences: {
                    cave: [{ entityId: 'kobold', label: 'Kobold', count: 2 }]
                }
            },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: 0
    };
}

describe('ensurePcSpellRollsInBeatPlan', () => {
    it('detects spell intent from player chat', () => {
        const slots = slotsWithSpellIntent(
            [{ id: 'm1', t: 1, authorSlot: 2, kind: 'action', text: 'cast fire bolt' }],
            [0, 1, 2]
        );
        expect(slots).toHaveLength(1);
        expect(slots[0]?.spellLabel.toLowerCase()).toContain('fire bolt');
    });

    it('injects spell attack and fire bolt damage when beat plan omitted rolls', () => {
        const game = spellCombatGame();
        const { plan, injectedSpellAttacks } = ensurePcSpellRollsInBeatPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [
                    {
                        id: 'a0',
                        label: 'Barry attack',
                        kind: 'attack',
                        sheetId: '0',
                        vsAc: 12
                    }
                ]
            },
            0,
            [0, 1, 2],
            [{ id: 'm1', t: 1, authorSlot: 2, kind: 'action', text: 'cast fire bolt' }]
        );
        expect(injectedSpellAttacks).toBe(1);
        expect(plan.rolls.some((r) => r.id === 'srv-pc-2-spell-atk')).toBe(true);
        expect(
            plan.rolls.some(
                (r) => r.id === 'srv-pc-2-spell-atk-dmg' && r.expression === '1d10'
            )
        ).toBe(true);
    });
});
