import { describe, expect, it } from 'vitest';
import { ABILITY_LABELS, ABILITY_ORDER, abilityEntries } from './abilityLabels';

describe('abilityLabels', () => {
    it('orders abilities in standard 5e sequence', () => {
        expect(ABILITY_ORDER).toEqual(['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);
    });

    it('maps keys to full names', () => {
        expect(ABILITY_LABELS.STR).toBe('Strength');
        expect(ABILITY_LABELS.CHA).toBe('Charisma');
    });

    it('builds labeled entries from scores', () => {
        const entries = abilityEntries({
            STR: 16,
            DEX: 14,
            CON: 12,
            INT: 10,
            WIS: 8,
            CHA: 6
        });
        expect(entries).toHaveLength(6);
        expect(entries[0]).toEqual({ key: 'STR', label: 'Strength', score: 16 });
        expect(entries[5]).toEqual({ key: 'CHA', label: 'Charisma', score: 6 });
    });
});
