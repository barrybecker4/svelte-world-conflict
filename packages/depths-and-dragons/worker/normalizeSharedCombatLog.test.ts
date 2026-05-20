import { describe, expect, it } from 'vitest';
import type { CharacterSheet } from '../src/lib/game/types';
import { normalizeSharedCombatLog } from './normalizeSharedCombatLog';

function sheet(name: string, current: number, max = 15): CharacterSheet {
    return {
        name,
        race: 'Human',
        class: 'Fighter',
        level: 1,
        hp: { current, max },
        ac: 14,
        conditions: [],
        inventory: [],
        spells: [],
        gold: 0
    };
}

describe('normalizeSharedCombatLog', () => {
    it('replaces You with the sole present PC name in a combat status block', () => {
        const narrative = `The spider falls.

Combat Status:
Creature: Defeated
Arachne: HP 5/10
You: HP 0/15`;
        const sheets = {
            '0': sheet('Briana', 6),
            '1': sheet('Arachne', 5, 10)
        };
        const out = normalizeSharedCombatLog(narrative, sheets, [0, 1]);
        expect(out).toContain('Briana: HP 0/15');
        expect(out).not.toMatch(/\bYou:/i);
    });

    it('leaves narrative unchanged when there is no You line', () => {
        const narrative = 'Combat Status:\nGoblin: HP 0/7';
        const sheets = { '0': sheet('Briana', 10) };
        expect(normalizeSharedCombatLog(narrative, sheets, [0])).toBe(narrative);
    });

    it('matches You line to PC by HP when several are present', () => {
        const narrative = `Combat Status:
You: HP 3/15`;
        const sheets = {
            '0': sheet('Briana', 3),
            '1': sheet('Kael', 12)
        };
        const out = normalizeSharedCombatLog(narrative, sheets, [0, 1]);
        expect(out).toBe(`Combat Status:
Briana: HP 3/15`);
    });

    it('uses recent player slot when HP does not match sheets', () => {
        const narrative = `Combat Status:
You: HP 0/15`;
        const sheets = {
            '0': sheet('Briana', 6),
            '1': sheet('Kael', 12)
        };
        const out = normalizeSharedCombatLog(narrative, sheets, [0, 1], [0]);
        expect(out).toContain('Briana: HP 0/15');
    });
});
