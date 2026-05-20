import { describe, it, expect } from 'vitest';
import { canCastSpell, spellUnavailable } from './spellSlots';
import type { CharacterSheet } from '../types';
import { createStarterSheet } from '../lifecycle/phases';

describe('spellSlots', () => {
    function wizardSheet(): CharacterSheet {
        const sheet = createStarterSheet(0, 'Mage', 'Wizard', 'Human');
        return sheet;
    }

    it('cantrips are always castable', () => {
        const sheet = wizardSheet();
        const cantrip = sheet.spells.find((s) => s.level === 0)!;
        sheet.spellSlots.byLevel['1']!.used = 2;
        expect(canCastSpell(sheet, cantrip)).toBe(true);
    });

    it('leveled spells unavailable when slots exhausted', () => {
        const sheet = wizardSheet();
        const leveled = sheet.spells.find((s) => s.level === 1)!;
        sheet.spellSlots.byLevel['1']!.used = 2;
        expect(canCastSpell(sheet, leveled)).toBe(false);
        expect(spellUnavailable(sheet, leveled)).toBe(true);
    });

    it('leveled spells available when slots remain', () => {
        const sheet = wizardSheet();
        const leveled = sheet.spells.find((s) => s.level === 1)!;
        expect(canCastSpell(sheet, leveled)).toBe(true);
    });
});
