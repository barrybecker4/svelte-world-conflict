import { describe, it, expect } from 'vitest';
import { parseBookkeepingDiff, parseCompressedSummary } from './index';
import { applyBookkeepingDiff } from '../apply/applyBookkeepingDiff';
import type { GameRecord } from '../../types';
import { createInitialDndState } from '../../lifecycle/phases';

function minimalGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'Hero', color: '#f00' }],
        dnd: createInitialDndState('sunless-citadel', [{ slotIndex: 0, name: 'Hero', color: '#f00' }], {
            '0': { characterName: 'Aldric', race: 'Elf', charClass: 'Wizard', gender: 'Male' }
        }),
        createdAt: Date.now()
    };
}

describe('bookkeeping', () => {
    it('parses valid diff', () => {
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: 'sheet-0', hp: { current: 8 } }],
            events: [{ kind: 'combat', text: 'Goblin hit', actors: ['Goblin'] }]
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].hp?.current).toBe(8);
    });

    it('applies hp delta with slot key', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', hp: { current: 5 } }],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.hp.current).toBe(5);
    });

    it('resolves legacy sheet-0 id', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: 'sheet-0', hp: { current: 3 } }],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.hp.current).toBe(3);
    });

    it('applies inventory add and remove', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [
                {
                    sheetId: '0',
                    inventoryAdd: [{ id: 'potion', name: 'Healing potion', quantity: 2 }],
                    inventoryRemove: ['dagger']
                }
            ],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        const sheet = game.dnd.sheets['0']!;
        expect(sheet.inventory.some(i => i.id === 'potion')).toBe(true);
        expect(sheet.inventory.some(i => i.id === 'dagger')).toBe(false);
    });

    it('coerces inventoryRemove objects to item ids', () => {
        const diff = parseBookkeepingDiff({
            deltas: [
                {
                    sheetId: '0',
                    inventoryRemove: [{ id: 'dagger', name: 'Dagger' }]
                }
            ],
            events: []
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].inventoryRemove).toEqual(['dagger']);
    });

    it('treats null spellSlotUse as omitted (LLM optional-field quirk)', () => {
        const diff = parseBookkeepingDiff({
            deltas: [
                { sheetId: '0', spellSlotUse: null, hp: { current: 8 } },
                { sheetId: '1', spellSlotUse: null }
            ],
            events: []
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].spellSlotUse).toBeUndefined();
        expect(diff!.deltas[0].hp?.current).toBe(8);
        expect(diff!.deltas[1].spellSlotUse).toBeUndefined();
    });

    it('treats null level, xp, and xpAdd as omitted (LLM optional-field quirk)', () => {
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', level: null, xp: null, xpAdd: null, goldAdd: 40 }],
            events: []
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].level).toBeUndefined();
        expect(diff!.deltas[0].xp).toBeUndefined();
        expect(diff!.deltas[0].xpAdd).toBeUndefined();
        expect(diff!.deltas[0].goldAdd).toBe(40);
    });

    it('applies spell slot use and long rest', () => {
        const game = minimalGame();
        const useDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 2 } }],
            events: []
        });
        applyBookkeepingDiff(game, useDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.spellSlots.byLevel['1']?.used).toBe(2);

        const restDiff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', longRest: true }],
            events: []
        });
        applyBookkeepingDiff(game, restDiff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.spellSlots.byLevel['1']?.used).toBe(0);
    });

    it('parses visualEntities', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            visualEntities: [
                {
                    id: 'goblin-scout',
                    label: 'Goblin scout',
                    appearance: 'Small green humanoid in rusted leather.'
                }
            ]
        });
        expect(diff).not.toBeNull();
        expect(diff!.visualEntities).toHaveLength(1);
        expect(diff!.visualEntities![0]!.id).toBe('goblin-scout');
    });

    it('drops visualEntities missing appearance and keeps complete entries', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            visualEntities: [
                { id: 'incomplete', label: 'Incomplete' },
                {
                    id: 'goblin-scout',
                    label: 'Goblin scout',
                    appearance: 'Small green humanoid in rusted leather.'
                }
            ]
        });
        expect(diff).not.toBeNull();
        expect(diff!.visualEntities).toEqual([
            {
                id: 'goblin-scout',
                label: 'Goblin scout',
                appearance: 'Small green humanoid in rusted leather.'
            }
        ]);
    });

    it('accepts name as label alias for visualEntities', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            visualEntities: [
                {
                    id: 'goblin-scout',
                    name: 'Goblin scout',
                    appearance: 'Small green humanoid in rusted leather.'
                }
            ]
        });
        expect(diff).not.toBeNull();
        expect(diff!.visualEntities).toEqual([
            {
                id: 'goblin-scout',
                label: 'Goblin scout',
                appearance: 'Small green humanoid in rusted leather.'
            }
        ]);
    });

    it('parses when all visualEntities are incomplete and keeps sibling fields', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            visualEntities: [{ id: 'incomplete', label: 'Incomplete' }],
            mapUpdate: {
                entityStates: [{ entityId: 'goblin-scout', state: 'defeated' }]
            }
        });
        expect(diff).not.toBeNull();
        expect(diff!.visualEntities).toEqual([]);
        expect(diff!.mapUpdate?.entityStates).toEqual([{ entityId: 'goblin-scout', state: 'defeated' }]);
    });

    it('merges visualEntities into game state', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            visualEntities: [
                {
                    id: 'kobold',
                    label: 'Kobold',
                    appearance: 'Small reptilian humanoid with a crude spear.'
                }
            ]
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.visualRegistry?.kobold?.appearance).toContain('reptilian');
    });

    it('coerces numeric sheetId and string actors', () => {
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: 0, hp: { current: '8' } }],
            events: [{ kind: 'Combat', text: 'Hit', actors: 'Kobold' }]
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].sheetId).toBe('0');
        expect(diff!.deltas[0].hp?.current).toBe(8);
        expect(diff!.events[0].kind).toBe('combat');
        expect(diff!.events[0].actors).toEqual(['Kobold']);
    });

    it('drops malformed events and null objective fields from LLM output', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [
                { text: 'Valid beat event', actors: null },
                { kind: 'loot' },
                { role: 'user', content: 'not an event delta' }
            ],
            objectiveUpdate: {
                subquestComplete: null,
                objectiveReveal: null,
                failureConditionId: null
            }
        });
        expect(diff).not.toBeNull();
        expect(diff!.events).toHaveLength(1);
        expect(diff!.events[0].text).toBe('Valid beat event');
        expect(diff!.events[0].kind).toBe('combat');
        expect(diff!.events[0].actors).toEqual([]);
        expect(diff!.objectiveUpdate).toEqual({});
    });

    it('normalizes mapUpdate doorStates field aliases and drops invalid entries', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: {
                doorStates: [
                    { fromRoomId: 'entry-chamber', toRoomId: 'trapped-corridor', state: 'open' },
                    { from: 'sealed-doors', to: 'guardian-hall', open: 'true' },
                    { open: true },
                    { from: 'armory', to: 'goblin-hall', open: false }
                ]
            }
        });
        expect(diff).not.toBeNull();
        expect(diff!.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true },
            { from: 'sealed-doors', to: 'guardian-hall', open: true },
            { from: 'armory', to: 'goblin-hall', open: false }
        ]);
    });

    it('normalizes mapUpdate present field aliases and drops invalid entries', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: {
                present: [
                    { id: 'goblin-scouts', label: 'Goblin scouts', roomId: 'goblin-hall', count: 2 },
                    { entityId: 'skeleton', name: 'Skeletons', locationId: 'crypt', count: '3' },
                    { label: 'Missing id', locationId: 'crypt' },
                    { entityId: 'rat', label: 'Rats', locationId: 'sewer' }
                ]
            }
        });
        expect(diff).not.toBeNull();
        expect(diff!.mapUpdate?.present).toEqual([
            { entityId: 'goblin-scouts', label: 'Goblin scouts', locationId: 'goblin-hall', count: 2 },
            { entityId: 'skeleton', label: 'Skeletons', locationId: 'crypt', count: 3 },
            { entityId: 'rat', label: 'Rats', locationId: 'sewer' }
        ]);
    });

    it('defaults missing deltas and events arrays', () => {
        const diff = parseBookkeepingDiff({ compressNow: false });
        expect(diff).not.toBeNull();
        expect(diff!.deltas).toEqual([]);
        expect(diff!.events).toEqual([]);
    });

    it('parses and applies xpAdd', () => {
        const game = minimalGame();
        game.dnd.sheets['0']!.xp = 100;
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', xpAdd: 25 }],
            events: []
        });
        expect(diff).not.toBeNull();
        expect(diff!.deltas[0].xpAdd).toBe(25);
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.xp).toBe(125);
    });

    it('applies xpAdd before xp override', () => {
        const game = minimalGame();
        game.dnd.sheets['0']!.xp = 100;
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', xpAdd: 25, xp: 200 }],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.xp).toBe(200);
    });

    it('applies goldAdd for purchases', () => {
        const game = minimalGame();
        game.dnd.sheets['0']!.silver = 0;
        expect(game.dnd.sheets['0']?.gold).toBe(10);
        const diff = parseBookkeepingDiff({
            deltas: [{ sheetId: '0', goldAdd: -7 }],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        expect(game.dnd.sheets['0']?.gold).toBe(3);
    });

    it('parses compressed summary JSON only', () => {
        expect(parseCompressedSummary({ summary: 'The party rested.' })).toEqual({
            summary: 'The party rested.'
        });
        expect(parseCompressedSummary('{"summary":"From JSON string"}')).toEqual({
            summary: 'From JSON string'
        });
        expect(parseCompressedSummary('They fought goblins in the cellar.')).toBeNull();
        expect(parseCompressedSummary({ response: { summary: 'Nested envelope.' } })).toBeNull();
        expect(parseBookkeepingDiff('The party rested.')).toBeNull();
    });

    it('treats null mapUpdate.levelTransition as omitted', () => {
        const diff = parseBookkeepingDiff({
            deltas: [],
            events: [],
            mapUpdate: { levelTransition: null }
        });
        expect(diff).not.toBeNull();
        expect(diff?.mapUpdate?.levelTransition).toBeUndefined();
    });

    it('parses objectiveUpdate', () => {
        const diff = parseBookkeepingDiff({
            objectiveUpdate: {
                primaryComplete: true,
                subquestComplete: 'belaks-journal'
            }
        });
        expect(diff?.objectiveUpdate?.primaryComplete).toBe(true);
        expect(diff?.objectiveUpdate?.subquestComplete).toBe('belaks-journal');
    });

    it('parses objectiveReveal in objectiveUpdate', () => {
        const diff = parseBookkeepingDiff({
            objectiveUpdate: { objectiveReveal: 'reclaim-forge' }
        });
        expect(diff?.objectiveUpdate?.objectiveReveal).toBe('reclaim-forge');
    });

    it('normalizes objectiveReveal array and object shapes from LLM output', () => {
        const fromArray = parseBookkeepingDiff({
            objectiveUpdate: { objectiveReveal: ['reclaim-forge', 'belaks-journal'] }
        });
        expect(fromArray?.objectiveUpdate?.objectiveReveal).toBe('reclaim-forge');
        expect(fromArray?.objectiveUpdate?.objectiveRevealIds).toEqual(['belaks-journal']);

        const fromObject = parseBookkeepingDiff({
            objectiveUpdate: { objectiveReveal: { id: 'reclaim-forge' } }
        });
        expect(fromObject?.objectiveUpdate?.objectiveReveal).toBe('reclaim-forge');

        const invalid = parseBookkeepingDiff({
            objectiveUpdate: { objectiveReveal: true, deltas: [], events: [] }
        });
        expect(invalid?.objectiveUpdate?.objectiveReveal).toBeUndefined();
    });

    it('normalizes subquestComplete boolean, object, and numeric shapes from LLM output', () => {
        const fromBoolean = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: { subquestComplete: true }
        });
        expect(fromBoolean).not.toBeNull();
        expect(fromBoolean?.objectiveUpdate?.subquestComplete).toBeUndefined();

        const fromObject = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: { subquestComplete: { id: 'belaks-journal' } }
        });
        expect(fromObject?.objectiveUpdate?.subquestComplete).toBe('belaks-journal');

        const fromNumber = parseBookkeepingDiff({
            deltas: [],
            events: [],
            objectiveUpdate: { subquestComplete: 42 }
        });
        expect(fromNumber?.objectiveUpdate?.subquestComplete).toBe('42');
    });

    it('applies language and feature deltas', () => {
        const game = minimalGame();
        const diff = parseBookkeepingDiff({
            deltas: [
                {
                    sheetId: '0',
                    languageAdd: ['Draconic'],
                    featureAdd: ['Ritual Caster']
                }
            ],
            events: []
        });
        applyBookkeepingDiff(game, diff!, Date.now(), 'main');
        const sheet = game.dnd.sheets['0']!;
        expect(sheet.languages).toContain('Draconic');
        expect(sheet.features).toContain('Ritual Caster');
    });
});
