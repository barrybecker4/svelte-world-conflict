import type { GameState } from '../types';

/** Mean humanity metrics across active companies; used by global tech impulse (MacroState-first). */
export function updateMacroTechDriverRollups(state: GameState): void {
    let sumTechAcceleration = 0;
    let sumOpenResearch = 0;
    let n = 0;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        sumTechAcceleration += company.humanityMetrics.techAcceleration;
        sumOpenResearch += company.humanityMetrics.openResearch;
        n++;
    }
    const macro = state.macro;
    macro.aggregateHumanityTechAcceleration = n > 0 ? sumTechAcceleration / n : 0;
    macro.aggregateHumanityOpenResearch = n > 0 ? sumOpenResearch / n : 0;
}
