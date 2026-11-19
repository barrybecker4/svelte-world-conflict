import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { Player, StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { AiDifficultyConfig } from '#lib/game/ai/aiDifficultyConfig.js';
import { distSq, sortedIds } from '#lib/game/simulation/entityHelpers.js';

export interface AiView {
    player: Player;
    config: AiDifficultyConfig;
    hq: StructureState | null;
    structures: StructureState[];
    engineers: UnitState[];
    idleEngineers: UnitState[];
    combatUnits: UnitState[];
    idleCombatUnits: UnitState[];
    counts: Partial<Record<StructureTypeId, number>>;
}

export function buildView(state: WarfrontState, player: Player, config: AiDifficultyConfig): AiView {
    const slot = player.slotIndex;
    const structures: StructureState[] = [];
    const counts: Partial<Record<StructureTypeId, number>> = {};
    let hq: StructureState | null = null;

    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== slot) continue;
        structures.push(s);
        counts[s.type] = (counts[s.type] ?? 0) + 1;
        if (s.type === 'hq') hq = s;
    }

    const engineers: UnitState[] = [];
    const idleEngineers: UnitState[] = [];
    const combatUnits: UnitState[] = [];
    const idleCombatUnits: UnitState[] = [];
    for (const id of sortedIds(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        if (UNIT_TYPES[u.type].buildPower > 0) {
            engineers.push(u);
            if (u.orders.length === 0) idleEngineers.push(u);
        } else if (UNIT_TYPES[u.type].weapon !== 'none') {
            combatUnits.push(u);
            if (u.orders.length === 0) idleCombatUnits.push(u);
        }
    }

    return { player, config, hq, structures, engineers, idleEngineers, combatUnits, idleCombatUnits, counts };
}

export function nearestIdleEngineer(view: AiView, x: number, y: number): UnitState | null {
    let best: UnitState | null = null;
    let bestD2 = Infinity;
    for (const engineer of view.idleEngineers) {
        const d2 = distSq(engineer.x, engineer.y, x, y);
        if (d2 < bestD2) {
            bestD2 = d2;
            best = engineer;
        }
    }
    return best;
}
