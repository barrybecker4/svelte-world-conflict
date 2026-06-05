import { describe, it, expect } from 'vitest';
import { createInitialDndState } from '../lifecycle/phases';
import { scenarioCoverImageUrl } from './scenarioAssets';
import {
    defaultScenarioId,
    getScenarioById,
    listScenarios
} from './scenarios';
import { CATALOG_SCENARIO_IDS } from './scenarioRegistry.generated';

describe('scenarios', () => {
    it('lists every catalog scenario', () => {
        expect(listScenarios()).toHaveLength(CATALOG_SCENARIO_IDS.length);
        expect(listScenarios().map((s) => s.id)).toEqual([...CATALOG_SCENARIO_IDS]);
    });

    it('defaults to Sunless Citadel', () => {
        expect(defaultScenarioId).toBe('sunless-citadel');
    });

    it.each(CATALOG_SCENARIO_IDS)('resolves %s with required fields', (id) => {
        const scenario = getScenarioById(id);
        expect(scenario).toBeDefined();
        expect(scenario!.title.trim().length).toBeGreaterThan(0);
        expect(scenario!.systemPromptIntro.trim().length).toBeGreaterThan(0);
        expect(scenario!.openingNarration.trim().length).toBeGreaterThan(0);
        expect(scenarioCoverImageUrl(id)).toBe(`/scenarios/${id}.webp`);
        expect(scenario!.startingLocation?.id).toBeTruthy();
        expect(scenario!.primaryObjective.id).toBeTruthy();
        expect(scenario!.subquestObjectives.length).toBeGreaterThanOrEqual(3);
        expect(scenario!.subquestObjectives.length).toBeLessThanOrEqual(4);
        expect(scenario!.outcomes.success.length).toBeGreaterThan(0);
        expect(scenario!.outcomes.failure.length).toBeGreaterThan(0);
        expect(scenario!.failureConditions.length).toBeGreaterThan(0);
        expect(scenario!.lorePackId).toBe(id);
    });

    it('uses crypt opening narration at game start', () => {
        const scenario = getScenarioById('crypt-of-the-ember-king')!;
        const state = createInitialDndState('crypt-of-the-ember-king', [
            { slotIndex: 0, name: 'Hero', color: '#f00' }
        ]);
        const opening = state.chatTail?.[0]?.text;
        expect(opening).toBe(scenario.openingNarration);
    });
});
