import { describe, it, expect } from 'vitest';
import { createInitialDndState } from '../lifecycle/phases';
import {
    defaultScenarioId,
    getScenarioById,
    listScenarios
} from './scenarios';

const SCENARIO_IDS = ['sunless-citadel', 'crypt-of-the-ember-king', 'forge-of-fury'] as const;

describe('scenarios', () => {
    it('lists three bundled scenarios', () => {
        expect(listScenarios()).toHaveLength(3);
    });

    it('defaults to Sunless Citadel', () => {
        expect(defaultScenarioId).toBe('sunless-citadel');
    });

    it.each(SCENARIO_IDS)('resolves %s with required fields', (id) => {
        const scenario = getScenarioById(id);
        expect(scenario).toBeDefined();
        expect(scenario!.title.trim().length).toBeGreaterThan(0);
        expect(scenario!.systemPromptIntro.trim().length).toBeGreaterThan(0);
        expect(scenario!.openingNarration.trim().length).toBeGreaterThan(0);
        expect(scenario!.initialSceneImageUrl.trim().length).toBeGreaterThan(0);
        expect(scenario!.initialSceneImageUrl).toBe(`/scenarios/${id}.webp`);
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
