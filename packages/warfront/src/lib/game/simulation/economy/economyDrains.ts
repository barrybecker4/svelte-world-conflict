import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { queueResearchDrain } from '#lib/game/research/researchPlant.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { appendEngineerWorkDrains } from '#lib/game/simulation/construction/constructionWork.js';
import { isStructureComplete } from '#lib/game/simulation/entityHelpers.js';
import { queueFactoryWork, type DrainRequest } from '#lib/game/simulation/economy/factorySpawn.js';

export function collectDrainRequests(
    state: WarfrontState,
    structures: StructureState[],
    buildPowerByTarget: Map<string, number>,
    unlocked: ReadonlySet<string>,
    research: WarfrontState['research'][number],
    dtSec: number,
    slot: number
): DrainRequest[] {
    const requests: DrainRequest[] = [];
    appendEngineerWorkDrains(
        state,
        structures,
        buildPowerByTarget,
        unlocked,
        dtSec,
        slot,
        requests
    );

    let researchCapacity = 0;
    for (const s of structures) {
        if (!isStructureComplete(s)) continue;
        const def = STRUCTURE_TYPES[s.type];
        const power = buildPowerByTarget.get(s.id) ?? 0;

        if (def.energyUpkeep > 0) {
            requests.push({ mass: 0, energy: def.energyUpkeep * dtSec, apply: () => {} });
        }

        if (def.isFactory) {
            queueFactoryWork(state, s, requests, power, dtSec, slot);
        }

        if (def.researchRate > 0) {
            researchCapacity += def.researchRate;
        }
    }

    queueResearchDrain(state, researchCapacity, unlocked, research, dtSec, slot, requests);
    return requests;
}
