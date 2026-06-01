import { describe, expect, it } from 'vitest';
import { defaultScenarioId, getScenarioById, listScenarios } from './scenarioBank';

describe('scenarioBank re-exports', () => {
    it('re-exports scenario registry from scenarios module', () => {
        expect(listScenarios().length).toBeGreaterThanOrEqual(3);
        expect(defaultScenarioId).toBe('sunless-citadel');
        expect(getScenarioById('forge-of-fury')?.id).toBe('forge-of-fury');
    });
});
