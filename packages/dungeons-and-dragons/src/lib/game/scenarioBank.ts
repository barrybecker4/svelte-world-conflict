import type { Scenario } from './types';

const modules = import.meta.glob('../data/scenarios/*.json', {
    eager: true,
    import: 'default'
}) as Record<string, Scenario>;

const all = Object.values(modules);

export function getScenarioById(id: string): Scenario | undefined {
    return all.find((s) => s.id === id);
}

export function listScenarios(): Scenario[] {
    return [...all];
}

export const defaultScenarioId = all[0]?.id ?? 'sunless-citadel';
