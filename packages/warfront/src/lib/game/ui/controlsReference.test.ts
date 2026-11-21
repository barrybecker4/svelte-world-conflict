import { describe, expect, it } from 'vitest';
import { CONTROLS_REFERENCE, selectAllCombatNotice } from '#lib/game/ui/controlsReference.js';

const allKeys = CONTROLS_REFERENCE.flatMap(section => section.entries.map(e => e.keys)).join(' | ');

describe('CONTROLS_REFERENCE', () => {
    it.each([
        'Left-drag',
        'Double-click',
        'Ctrl/Cmd+A',
        'A, then click ground',
        'S',
        'E',
        'Tab',
        'Space / O',
        'F',
        '? / F1',
        '1–5'
    ])('documents %s', key => {
        expect(allKeys).toContain(key);
    });

    it('explains that Ctrl/Cmd+A skips engineers', () => {
        const entry = CONTROLS_REFERENCE.flatMap(s => s.entries).find(e => e.keys === 'Ctrl/Cmd+A');
        expect(entry?.action).toMatch(/engineers excluded/);
    });

    it('uses unique keys within each section', () => {
        for (const section of CONTROLS_REFERENCE) {
            const keys = section.entries.map(e => e.keys);
            expect(new Set(keys).size).toBe(keys.length);
        }
    });
});

describe('selectAllCombatNotice', () => {
    it('pluralizes and mentions engineers', () => {
        expect(selectAllCombatNotice(1)).toBe('Selected 1 combat unit (engineers excluded).');
        expect(selectAllCombatNotice(7)).toBe('Selected 7 combat units (engineers excluded).');
    });

    it('explains an empty result', () => {
        expect(selectAllCombatNotice(0)).toMatch(/No combat units/);
    });
});
