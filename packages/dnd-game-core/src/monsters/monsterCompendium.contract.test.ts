import { describe, expect, it } from 'vitest';
import { listMapBankScenarios, loadStaticBlueprint } from '../level/generation/mapBank';
import { MAP_BANK_MANIFESTS } from '../level/generation/mapVariantRegistry';
import { resolveMonsterEntry } from './monsterCompendium';

describe('monster compendium contract', () => {
    it('resolves every static blueprint monster entityId', () => {
        const missing: string[] = [];

        for (const manifest of MAP_BANK_MANIFESTS) {
            for (const [levelId, variantIds] of Object.entries(manifest.levels)) {
                for (const variantId of variantIds) {
                    const blueprint = loadStaticBlueprint(manifest.scenarioId, levelId, variantId);
                    for (const entity of blueprint.entities) {
                        if (entity.kind !== 'monster') continue;
                        const key = entity.entityId?.trim() || entity.label.trim();
                        if (!resolveMonsterEntry(entity.entityId, entity.label)) {
                            missing.push(`${manifest.scenarioId}/${levelId}/${variantId}: ${key}`);
                        }
                    }
                }
            }
        }

        expect(missing).toEqual([]);
    });

    it('covers every map-bank scenario', () => {
        expect(listMapBankScenarios().length).toBeGreaterThan(0);
    });
});
