import { describe, expect, it } from 'vitest';
import { monsterCombatProfileForEntityId } from './monsterCombatProfile';

describe('monsterCombatProfileForEntityId', () => {
    it('returns known profile by entity id', () => {
        const profile = monsterCombatProfileForEntityId('zombie', 'Shambler', 'medium');
        expect(profile.attackModifier).toBe(3);
        expect(profile.damageExpression).toBe('1d6+1');
        expect(profile.attackLabel).toBe('Zombie slam');
    });

    it('normalizes entity id spacing and case', () => {
        const profile = monsterCombatProfileForEntityId('Giant Spider', 'Spider', 'easy');
        expect(profile.attackLabel).toBe('Giant spider bite');
    });

    it('adds +2 attack modifier on hard difficulty', () => {
        const easy = monsterCombatProfileForEntityId('goblin', 'Goblin', 'easy');
        const hard = monsterCombatProfileForEntityId('goblin', 'Goblin', 'hard');
        expect(hard.attackModifier).toBe(easy.attackModifier + 2);
    });

    it('falls back to label match when entity id unknown', () => {
        const profile = monsterCombatProfileForEntityId(undefined, 'A hungry Wolf', 'medium');
        expect(profile.attackLabel).toBe('Wolf bite');
    });

    it('uses default profile for unknown monsters', () => {
        const profile = monsterCombatProfileForEntityId('unknown-thing', 'Weirdo', 'medium');
        expect(profile.attackModifier).toBe(3);
        expect(profile.damageExpression).toBe('1d6+2');
        expect(profile.attackLabel).toBe('Monster attack');
    });
});
