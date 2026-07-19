import type { ResearchProjectId } from '$lib/game/constants/researchProjects';
import {
    effectiveStructureMaxHp,
    effectiveUnitMaxHp,
    hpTopUpForStructure,
    hpTopUpForUnit,
    projectAffectsMaxHp
} from '$lib/game/research/researchEffects';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { sortedIds } from '$lib/game/simulation/entityHelpers';

/** After a project unlocks, top up HP on owned entities whose max HP increased. */
export function applyResearchHpTopUp(
    state: WarfrontState,
    slot: number,
    projectId: ResearchProjectId,
    unlockedBefore: readonly ResearchProjectId[]
): void {
    if (!projectAffectsMaxHp(projectId)) return;
    const unlockedAfter = state.research[slot]?.unlocked ?? [];

    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const gain = hpTopUpForUnit(unit.type, unlockedBefore, unlockedAfter);
        if (gain <= 0) continue;
        const maxHp = effectiveUnitMaxHp(unit.type, unlockedAfter);
        unit.hp = Math.min(maxHp, unit.hp + gain);
    }

    for (const id of sortedIds(state.structures)) {
        const structure = state.structures[id]!;
        if (structure.owner !== slot) continue;
        const gain = hpTopUpForStructure(structure.type, unlockedBefore, unlockedAfter);
        if (gain <= 0) continue;
        const maxHp = effectiveStructureMaxHp(structure.type, unlockedAfter);
        structure.hp = Math.min(maxHp, structure.hp + gain);
    }
}
