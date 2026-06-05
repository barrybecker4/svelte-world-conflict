import type { Scenario } from '../types';
import sunlessCitadel from '../../data/scenarios/sunless-citadel.json';
import cryptOfTheEmberKing from '../../data/scenarios/crypt-of-the-ember-king.json';
import forgeOfFury from '../../data/scenarios/forge-of-fury.json';
import { validateAllScenarioConstraints } from '../level/constraints/levelConstraints';

const scenarios: Scenario[] = [
    sunlessCitadel as Scenario,
    cryptOfTheEmberKing as Scenario,
    forgeOfFury as Scenario
];

const constraintValidation = validateAllScenarioConstraints(scenarios.map((s) => s.id));
if (!constraintValidation.ok) {
    throw new Error(
        `Missing level constraints packs for scenarios: ${constraintValidation.missing.join(', ')}`
    );
}

export function getScenarioById(id: string): Scenario | undefined {
    return scenarios.find((s) => s.id === id);
}

export function listScenarios(): Scenario[] {
    return [...scenarios];
}

export const defaultScenarioId = scenarios[0]?.id ?? 'sunless-citadel';
