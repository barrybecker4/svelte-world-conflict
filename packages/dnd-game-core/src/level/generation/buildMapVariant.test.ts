import { describe, expect, it } from 'vitest';
import catalog from '../../../data/scenarios/catalog.json';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import {
    MAX_VARIANT_ATTEMPTS,
    buildMapVariantFromSeed,
    buildMapVariantFromSeedWithMeta
} from './buildMapVariant';

const PROCEDURAL_VARIANT_A_SCENARIOS = catalog.scenarios
    .filter((s) => !s.mapGeneration?.preserveVariants?.includes('a'))
    .map((s) => s.id);

const TRIALS_PER_LEVEL = 24;

describe('buildMapVariantFromSeed', () => {
    it('builds a valid procedural variant for each level in procedural scenarios', () => {
        for (const scenarioId of PROCEDURAL_VARIANT_A_SCENARIOS) {
            const constraints = requireLevelConstraints(scenarioId);
            for (const level of constraints.levels) {
                const { blueprint, baked } = buildMapVariantFromSeed(
                    constraints,
                    scenarioId,
                    level.id,
                    'a'
                );
                expect(blueprint.variantId).toBe('a');
                expect(blueprint.authoredTileGrid).toEqual(baked);
                expect(blueprint.levelId).toBe(level.id);
            }
        }
    });

    it(`succeeds within MAX_VARIANT_ATTEMPTS (${MAX_VARIANT_ATTEMPTS}) across repeated seeds`, () => {
        let observedMax = 0;

        for (const scenarioId of PROCEDURAL_VARIANT_A_SCENARIOS) {
            const constraints = requireLevelConstraints(scenarioId);
            for (const level of constraints.levels) {
                for (let trial = 0; trial < TRIALS_PER_LEVEL; trial++) {
                    const variantId = `calibration-${level.id}-${trial}`;
                    const { attempts } = buildMapVariantFromSeedWithMeta(
                        constraints,
                        scenarioId,
                        level.id,
                        variantId,
                        { maxAttempts: MAX_VARIANT_ATTEMPTS }
                    );
                    observedMax = Math.max(observedMax, attempts);
                    expect(attempts).toBeLessThanOrEqual(MAX_VARIANT_ATTEMPTS);
                }
            }
        }

        expect(observedMax).toBeLessThanOrEqual(MAX_VARIANT_ATTEMPTS);
        expect(observedMax).toBeGreaterThan(0);
    });
});
