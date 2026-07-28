import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import {
    effectiveStructureMaxHp,
    effectiveUnitMaxHp
} from '$lib/game/research/researchEffects';
import { queueResearchDrain } from '$lib/game/research/researchPlant';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { initializeShieldPool } from '$lib/game/simulation/combat/damage';
import { isStructureComplete, sortedIds } from '$lib/game/simulation/entityHelpers';
import { queueFactoryWork, type DrainRequest } from '$lib/game/simulation/economy/factorySpawn';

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
    let researchCapacity = 0;
    for (const s of structures) {
        const def = STRUCTURE_TYPES[s.type];

        if (!isStructureComplete(s)) {
            pushConstructionDrain(state, s, def, buildPowerByTarget.get(s.id) ?? 0, unlocked, dtSec, requests);
            continue;
        }

        const power = buildPowerByTarget.get(s.id) ?? 0;
        const maxHp = effectiveStructureMaxHp(s.type, unlocked);
        if (s.hp < maxHp) {
            pushRepairDrain(s, maxHp, def.massCost, def.energyCost, def.buildTimeSec, power, dtSec, requests);
        }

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

    for (const id of sortedIds(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slot) continue;
        const power = buildPowerByTarget.get(unit.id) ?? 0;
        if (power <= 0) continue;
        const maxHp = effectiveUnitMaxHp(unit.type, unlocked);
        if (unit.hp >= maxHp) continue;
        const def = UNIT_TYPES[unit.type];
        pushRepairDrain(unit, maxHp, def.massCost, def.energyCost, def.buildTimeSec, power, dtSec, requests);
    }

    queueResearchDrain(state, researchCapacity, unlocked, research, dtSec, slot, requests);
    return requests;
}

function pushConstructionDrain(
    state: WarfrontState,
    s: StructureState,
    def: (typeof STRUCTURE_TYPES)[StructureState['type']],
    power: number,
    unlocked: ReadonlySet<string>,
    dtSec: number,
    requests: DrainRequest[]
): void {
    if (power <= 0) return;
    // Engineer is on-site: mark construction begun even if resources fully stall this tick,
    // so enemies can contest the site (queued blueprints stay invulnerable until then).
    if (s.buildProgress <= 0) s.buildProgress = Number.EPSILON;
    const maxHp = effectiveStructureMaxHp(s.type, unlocked);
    const rate = (power * dtSec) / def.buildTimeSec;
    requests.push({
        mass: def.massCost * rate,
        energy: def.energyCost * rate,
        apply: stall => {
            const before = s.buildProgress;
            s.buildProgress = Math.min(1, s.buildProgress + rate * stall);
            s.hp = Math.min(maxHp, s.hp + maxHp * rate * stall);
            if (s.buildProgress >= 1) {
                s.hp = Math.max(s.hp, maxHp * 0.5);
                if (before < 1) {
                    const owner = state.players.find(p => p.slotIndex === s.owner);
                    if (owner) owner.structuresBuilt++;
                    if (s.type === 'shieldGenerator') {
                        initializeShieldPool(s);
                    }
                }
            }
        }
    });
}

/** Restore HP on a damaged complete structure or unit (same cost curve as construction). */
function pushRepairDrain(
    entity: { hp: number },
    maxHp: number,
    massCost: number,
    energyCost: number,
    buildTimeSec: number,
    power: number,
    dtSec: number,
    requests: DrainRequest[]
): void {
    if (power <= 0 || maxHp <= 0 || entity.hp >= maxHp) return;
    const rate = (power * dtSec) / buildTimeSec;
    requests.push({
        mass: massCost * rate,
        energy: energyCost * rate,
        apply: stall => {
            entity.hp = Math.min(maxHp, entity.hp + maxHp * rate * stall);
        }
    });
}
