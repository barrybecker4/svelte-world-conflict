import { describe, expect, it } from 'vitest';
import { baseXpForMonster, encounterXp } from './monsterXp';

describe('monsterXp', () => {
    it('maps known entityIds to SRD XP', () => {
        expect(baseXpForMonster('orc', 'Orc')).toBe(100);
        expect(baseXpForMonster('goblin', 'Goblin')).toBe(50);
        expect(baseXpForMonster('kobold', 'Kobold')).toBe(25);
    });

    it('falls back to label keywords', () => {
        expect(baseXpForMonster(undefined, 'Orc Berserker')).toBe(100);
        expect(baseXpForMonster(undefined, 'Goblin Scout')).toBe(50);
    });

    it('uses conservative default for unknown types', () => {
        expect(baseXpForMonster(undefined, 'Mysterious Beast')).toBe(25);
    });

    it('multiplies encounter XP by count', () => {
        expect(encounterXp({ entityId: 'orc', label: 'Orc', count: 3 })).toBe(300);
        expect(encounterXp({ entityId: 'goblin', label: 'Goblin', count: 2 })).toBe(100);
    });
});
