import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import type { UnitTypeId } from '$lib/game/constants/unitTypes';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { canProduce } from '$lib/game/actions/commands';
import type { AiView } from '$lib/game/ai/aiView';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';

const ENGINEER_TARGET = 4;

export function manageProduction(state: WarfrontState, view: AiView): void {
    const slot = view.player.slotIndex;
    const needEngineers = view.engineers.length < ENGINEER_TARGET;
    const unlocked = new Set(state.research[slot]?.unlocked ?? []);

    for (const factory of view.structures) {
        const def = STRUCTURE_TYPES[factory.type];
        if (!def.isFactory || !isStructureComplete(factory)) continue;

        if (factory.type === 'hq') {
            if (needEngineers && !factory.production && factory.buildQueue.length === 0) {
                factory.buildQueue.push('engineer');
            }
            continue;
        }

        const desired = pickUnitType(state, view, unlocked);
        if (factory.autoBuild !== desired && canProduce(state, factory, slot, desired)) {
            factory.autoBuild = desired;
        }
    }
}

/** Composition-driven auto-build choice for land factories. */
export function pickUnitType(state: WarfrontState, view: AiView, unlocked: Set<string>): UnitTypeId {
    let tanks = 0;
    let artillery = 0;
    let scouts = 0;
    for (const unit of view.combatUnits) {
        if (unit.type === 'tank' || unit.type === 'heavyTank') tanks++;
        else if (unit.type === 'mobileArtillery' || unit.type === 'rocketTruck') artillery++;
        else if (unit.type === 'scout') scouts++;
    }
    const total = Math.max(1, tanks + artillery + scouts);
    if (state.gameplaySettings.fogOfWar && scouts / total < 0.08) return 'scout';
    if (artillery / total < 0.25) return unlocked.has('heavyVehicles') ? 'rocketTruck' : 'mobileArtillery';
    return unlocked.has('heavyVehicles') ? 'heavyTank' : 'tank';
}
