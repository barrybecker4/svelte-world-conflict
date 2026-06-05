import { describe, expect, it } from 'vitest';
import {
    baseXpForMonster,
    listCompendiumEntityIds,
    monsterCombatProfileForEntityId,
    normalizeMonsterEntityId,
    proceduralMonsterTemplates,
    resolveMonsterEntry
} from './monsterCompendium';

describe('monsterCompendium', () => {
    it('lists all canonical entity ids', () => {
        expect(listCompendiumEntityIds()).toContain('goblin');
        expect(listCompendiumEntityIds()).toContain('giant_spider');
        expect(listCompendiumEntityIds()).toHaveLength(16);
    });

    it('resolves by entity id', () => {
        const entry = resolveMonsterEntry('zombie', 'Shambler');
        expect(entry?.entityId).toBe('zombie');
        expect(entry?.xp).toBe(50);
    });

    it('resolves aliases', () => {
        const entry = resolveMonsterEntry('giant-spider', 'Spider');
        expect(entry?.entityId).toBe('giant_spider');
    });

    it('normalizes entity id spacing and case', () => {
        expect(normalizeMonsterEntityId('Giant Spider')).toBe('giant-spider');
        const entry = resolveMonsterEntry('Giant Spider', 'Spider');
        expect(entry?.entityId).toBe('giant_spider');
    });

    it('falls back to label word boundary', () => {
        expect(resolveMonsterEntry(undefined, 'Orc Berserker')?.entityId).toBe('orc');
        expect(baseXpForMonster(undefined, 'Goblin Scout')).toBe(50);
    });

    it('falls back to label substring', () => {
        expect(resolveMonsterEntry(undefined, 'A hungry Wolf')?.entityId).toBe('wolf');
    });

    it('uses conservative default xp for unknown types', () => {
        expect(baseXpForMonster(undefined, 'Mysterious Beast')).toBe(25);
    });

    it('adds +2 attack modifier on hard difficulty', () => {
        const easy = monsterCombatProfileForEntityId('goblin', 'Goblin', 'easy');
        const hard = monsterCombatProfileForEntityId('goblin', 'Goblin', 'hard');
        expect(hard.attackModifier).toBe(easy.attackModifier + 2);
    });

    it('uses default combat profile for unknown monsters', () => {
        const profile = monsterCombatProfileForEntityId('unknown-thing', 'Weirdo', 'medium');
        expect(profile.attackModifier).toBe(3);
        expect(profile.damageExpression).toBe('1d6+2');
        expect(profile.attackLabel).toBe('Monster attack');
    });

    it('exposes procedural spawn templates with tier and count', () => {
        const templates = proceduralMonsterTemplates();
        expect(templates).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ entityId: 'goblin', tier: 'weak', count: 2 }),
                expect.objectContaining({ entityId: 'kobold', tier: 'weak', count: 3 }),
                expect.objectContaining({ entityId: 'orc', tier: 'tough', count: 2 })
            ])
        );
        expect(templates).toHaveLength(6);
    });
});
