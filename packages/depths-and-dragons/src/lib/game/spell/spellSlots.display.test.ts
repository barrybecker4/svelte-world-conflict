import { describe, it, expect } from 'vitest';
import { formatSpellSlotDisplay, spellSlotsRemaining } from './spellSlots';
import { createStarterSheet } from '../lifecycle/phases';

describe('spell slot display', () => {
    it('shows remaining/max for a fresh wizard', () => {
        const sheet = createStarterSheet(0, 'Elara', 'Wizard', 'Elf');
        const entry = sheet.spellSlots.byLevel['1']!;
        expect(spellSlotsRemaining(entry)).toBe(2);
        expect(formatSpellSlotDisplay('1', entry)).toBe('L1 2/2');
    });

    it('shows 0 remaining when all slots used', () => {
        const sheet = createStarterSheet(0, 'Elara', 'Wizard', 'Elf');
        const entry = sheet.spellSlots.byLevel['1']!;
        entry.used = 2;
        expect(formatSpellSlotDisplay('1', entry)).toBe('L1 0/2');
    });
});
