import { describe, expect, it, vi } from 'vitest';
import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import { StructuredLlmParseError } from '../llm/structuredLlmDebug';
import type { LLMProvider } from '../llm';
import { extractSheetSync } from './extractSheetSync';

function sheet(partial: Partial<CharacterSheet> & Pick<CharacterSheet, 'name' | 'ownerSlot' | 'inventory'>): CharacterSheet {
    return {
        id: `s${partial.ownerSlot}`,
        class: 'Fighter',
        race: 'Human',
        gender: 'Female',
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 14,
        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
        savingThrows: [],
        skills: [],
        spells: [],
        spellSlots: { byLevel: {} },
        languages: ['Common'],
        features: [],
        conditions: [],
        xp: 0,
        gold: 0,
        notes: '',
        ...partial
    };
}

function minimalGame(sheets: Record<string, CharacterSheet>): GameRecord {
    return {
        id: 'g1',
        dnd: {
            sheets,
            party: { groups: [{ id: 'g', memberSlots: Object.keys(sheets).map(Number) }] }
        }
    } as unknown as GameRecord;
}

describe('extractSheetSync', () => {
    it('coerces bare dagger payload using inventory ownership across witnesses', async () => {
        const generateStructured = vi.fn().mockImplementation(async (req: { parse: (raw: unknown) => unknown }) => {
            return req.parse({ id: 'dagger', name: 'Dagger' });
        });
        const provider = { name: 'test', generateStructured } as unknown as LLMProvider;
        const game = minimalGame({
            '0': sheet({
                name: 'Aria',
                ownerSlot: 0,
                inventory: [{ id: 'dagger', name: 'Dagger' }]
            }),
            '1': sheet({
                name: 'Borin',
                ownerSlot: 1,
                inventory: [{ id: 'longsword', name: 'Longsword' }]
            })
        });

        const result = await extractSheetSync('g1', provider, 'Aria hurls her dagger.', [], game, [0, 1], {
            oocOnlyBeat: false,
            threadId: 'main'
        });

        expect(generateStructured).toHaveBeenCalledTimes(1);
        expect(result.deltas).toEqual([{ sheetId: '0', inventoryRemove: ['dagger'] }]);
    });

    it('retries once then returns empty deltas when parse keeps failing', async () => {
        const generateStructured = vi.fn().mockRejectedValue(
            new StructuredLlmParseError('Failed to parse structured LLM response', {
                jsonPreview: '{"id":"mystery","name":"Mystery"}'
            })
        );
        const provider = { name: 'test', generateStructured } as unknown as LLMProvider;
        const game = minimalGame({
            '0': sheet({ name: 'Aria', ownerSlot: 0, inventory: [] }),
            '1': sheet({ name: 'Borin', ownerSlot: 1, inventory: [] })
        });

        const result = await extractSheetSync('g1', provider, 'Nothing useful.', [], game, [0, 1], {
            oocOnlyBeat: false,
            threadId: 'main'
        });

        expect(generateStructured).toHaveBeenCalledTimes(2);
        expect(result.deltas).toEqual([]);
    });

    it('succeeds on retry after first parse failure', async () => {
        const generateStructured = vi
            .fn()
            .mockRejectedValueOnce(new StructuredLlmParseError('Failed to parse structured LLM response'))
            .mockResolvedValueOnce({ deltas: [{ sheetId: '0', goldAdd: 5 }] });
        const provider = { name: 'test', generateStructured } as unknown as LLMProvider;
        const game = minimalGame({
            '0': sheet({ name: 'Aria', ownerSlot: 0, inventory: [] })
        });

        const result = await extractSheetSync('g1', provider, 'You find 5 gp.', [], game, [0], {
            oocOnlyBeat: false,
            threadId: 'main'
        });

        expect(generateStructured).toHaveBeenCalledTimes(2);
        expect(result.deltas).toEqual([{ sheetId: '0', goldAdd: 5 }]);
    });
});
