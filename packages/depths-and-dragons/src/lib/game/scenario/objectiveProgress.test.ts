import { describe, it, expect } from 'vitest';
import {
    applyObjectiveUpdate,
    createInitialObjectiveProgress,
    isScenarioComplete,
    pendingOutcome
} from './objectiveProgress';
import { getScenarioById } from './scenarios';

describe('objectiveProgress', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('marks primary complete', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, { primaryComplete: true });
        expect(next.primaryComplete).toBe(true);
        expect(pendingOutcome(next)).toBe('success');
    });

    it('ignores unknown subquest ids', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, { subquestComplete: 'bogus' });
        expect(next.subquestsComplete).toEqual([]);
    });

    it('records valid subquest completion', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            subquestComplete: 'belaks-journal'
        });
        expect(next.subquestsComplete).toContain('belaks-journal');
    });

    it('marks failure with valid condition id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            scenarioFailed: true,
            failureConditionId: 'tpk'
        });
        expect(next.outcome).toBe('failure');
        expect(isScenarioComplete(next)).toBe(true);
        expect(pendingOutcome(next)).toBe('failure');
    });

    it('ignores failure without valid condition id', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            scenarioFailed: true,
            failureConditionId: 'invalid'
        });
        expect(next.outcome).toBeUndefined();
    });
});
