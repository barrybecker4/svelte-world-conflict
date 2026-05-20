import type { Scenario } from '../types';
import sunlessCitadel from '../../data/scenarios/sunless-citadel.json';

const scenarios: Scenario[] = [sunlessCitadel as Scenario];

export function getScenarioById(id: string): Scenario | undefined {
    return scenarios.find((s) => s.id === id);
}

export function listScenarios(): Scenario[] {
    return [...scenarios];
}

export const defaultScenarioId = scenarios[0]?.id ?? 'sunless-citadel';
