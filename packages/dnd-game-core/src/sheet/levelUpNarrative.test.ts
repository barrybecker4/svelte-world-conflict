import { describe, expect, it } from 'vitest';
import type { LevelUpChange } from './levelAdvancement';
import { diffSpellSlotsSummary, formatLevelUpNarrative } from './levelUpNarrative';

describe('levelUpNarrative', () => {
    it('lists HP and spell slot deltas', () => {
        const change: LevelUpChange = {
            sheetId: '0',
            name: 'Elara',
            fromLevel: 1,
            toLevel: 2,
            hpBefore: { current: 8, max: 8 },
            hpAfter: { current: 14, max: 14 },
            spellSlotsBefore: { byLevel: { '1': { max: 2, used: 0 } } },
            spellSlotsAfter: { byLevel: { '1': { max: 3, used: 0 } } }
        };
        const text = formatLevelUpNarrative([change]);
        expect(text).toContain('Elara advances to level 2');
        expect(text).toContain('8 to 14');
        expect(text).toContain('1st level 2 → 3');
        expect(text).toContain('OOC');
    });

    it('formats multiple PCs in one message', () => {
        const mk = (name: string): LevelUpChange => ({
            sheetId: '0',
            name,
            fromLevel: 1,
            toLevel: 2,
            hpBefore: { current: 10, max: 10 },
            hpAfter: { current: 18, max: 18 },
            spellSlotsBefore: { byLevel: {} },
            spellSlotsAfter: { byLevel: {} }
        });
        const text = formatLevelUpNarrative([mk('Bar'), mk('Aria')]);
        expect(text).toContain('Bar advances');
        expect(text).toContain('Aria advances');
    });

    it('diffSpellSlotsSummary skips unchanged levels', () => {
        expect(
            diffSpellSlotsSummary(
                { byLevel: { '1': { max: 2, used: 0 } } },
                { byLevel: { '1': { max: 2, used: 0 } } }
            )
        ).toEqual([]);
    });
});
