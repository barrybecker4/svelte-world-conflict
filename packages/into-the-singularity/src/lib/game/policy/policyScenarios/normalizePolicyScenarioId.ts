import { POLICY_SCENARIO_IDS, type PolicyScenarioId } from './policyScenarioTypes';

export function normalizePolicyScenarioId(value: unknown): PolicyScenarioId | undefined {
    if (value == null || value === '') return undefined;
    return POLICY_SCENARIO_IDS.includes(value as PolicyScenarioId) ? (value as PolicyScenarioId) : undefined;
}
