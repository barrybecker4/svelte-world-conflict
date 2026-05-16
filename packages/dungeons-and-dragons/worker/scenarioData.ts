import type { Scenario } from '../src/lib/game/types';
import sunlessCitadel from '../src/lib/data/scenarios/sunless-citadel.json';

const scenarios: Scenario[] = [sunlessCitadel as Scenario];

export function getScenarioById(id: string): Scenario | undefined {
    return scenarios.find((s) => s.id === id);
}
