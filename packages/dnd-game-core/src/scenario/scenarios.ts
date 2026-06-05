import type { Scenario } from './types';
import { validateAllScenarioConstraints } from '../level/constraints/levelConstraints';
import {
    DEFAULT_SCENARIO_ID,
    SCENARIOS
} from './scenarioRegistry.generated';

const constraintValidation = validateAllScenarioConstraints(SCENARIOS.map((s) => s.id));
if (!constraintValidation.ok) {
    throw new Error(
        `Missing level constraints packs for scenarios: ${constraintValidation.missing.join(', ')}`
    );
}

export function getScenarioById(id: string): Scenario | undefined {
    return SCENARIOS.find((s) => s.id === id);
}

export function listScenarios(): Scenario[] {
    return [...SCENARIOS];
}

export const defaultScenarioId = DEFAULT_SCENARIO_ID;
