import { isStationaryArtillery, STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import {
    RESEARCH_PROJECT_IDS,
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    canResearch,
    hasResearch,
    isEconomyUpgradeActive,
    type ResearchProjectId
} from '$lib/game/constants/researchProjects';
import type { StructureState, WarfrontState } from '$lib/game/entities/gameTypes';
import { formatRate } from '$lib/game/ui/economyDisplay';

export interface StructureIncomeLine {
    label: string;
    upgraded: boolean;
    boostNote: string | null;
}

export interface ArtilleryHoldFireSelection {
    structureIds: string[];
    /** True when every selected artillery is holding fire (button shows "Fire"). */
    allHoldFire: boolean;
    counts: Array<{ type: StructureTypeId; name: string; count: number }>;
}

/** Structure-only selection of completed owned stationary artillery, or null. */
export function artilleryHoldFireSelection(
    state: WarfrontState,
    ids: Set<string>,
    localSlotIndex: number | null
): ArtilleryHoldFireSelection | null {
    if (localSlotIndex === null || ids.size === 0) return null;

    const artillery: StructureState[] = [];
    for (const id of ids) {
        if (state.units[id]) return null;
        const structure = state.structures[id];
        if (!structure) continue;
        if (
            structure.owner !== localSlotIndex ||
            !isStationaryArtillery(structure.type) ||
            structure.buildProgress < 1
        ) {
            return null;
        }
        artillery.push(structure);
    }
    if (artillery.length === 0) return null;

    const countMap = new Map<StructureTypeId, number>();
    for (const s of artillery) {
        countMap.set(s.type, (countMap.get(s.type) ?? 0) + 1);
    }
    return {
        structureIds: artillery.map(s => s.id),
        allHoldFire: artillery.every(s => s.holdFire),
        counts: [...countMap.entries()].map(([type, count]) => ({
            type,
            name: STRUCTURE_TYPES[type].name,
            count
        }))
    };
}

export function producibleUnitsFor(
    structure: StructureState | null,
    unlocked: ReadonlySet<ResearchProjectId>
): UnitTypeId[] {
    if (!structure || !STRUCTURE_TYPES[structure.type].isFactory || structure.buildProgress < 1) {
        return [];
    }
    if (structure.type === 'hq') return ['engineer'];
    return (Object.keys(UNIT_TYPES) as UnitTypeId[]).filter(t => {
        const req = UNIT_TYPES[t].requiresResearch;
        return req === null || hasResearch(unlocked, req);
    });
}

export function availableProjectsFor(
    structure: StructureState | null,
    unlocked: ReadonlySet<ResearchProjectId>
): ResearchProjectId[] {
    if (!structure || structure.type !== 'researchPlant' || structure.buildProgress < 1) {
        return [];
    }
    return RESEARCH_PROJECT_IDS.filter(id => canResearch(unlocked, id));
}

export function isStructureBuildable(
    type: StructureTypeId,
    unlocked: ReadonlySet<ResearchProjectId>
): boolean {
    const req = STRUCTURE_TYPES[type].requiresResearch;
    return req === null || hasResearch(unlocked, req);
}

export function projectProgressPercent(
    research: { progress: Partial<Record<ResearchProjectId, number>> } | undefined,
    id: ResearchProjectId
): number {
    return Math.round((research?.progress[id] ?? 0) * 100);
}

export function structureIncomeLine(
    structure: StructureState | null,
    state: WarfrontState
): StructureIncomeLine | null {
    if (!structure || structure.buildProgress < 1) return null;
    const def = STRUCTURE_TYPES[structure.type];
    const ownerUnlocked = new Set(state.research[structure.owner]?.unlocked ?? []);
    const upgraded = isEconomyUpgradeActive(ownerUnlocked, structure.type);
    if (structure.type === 'extractor' && def.massIncome > 0) {
        const rate = upgraded ? def.massIncome * EXTRACTION_UPGRADE_MULTIPLIER : def.massIncome;
        return {
            label: `+${formatRate(rate)} mass/s`,
            upgraded,
            boostNote: upgraded ? '↑50% Improved Extraction' : null
        };
    }
    if (structure.type === 'powerPlant' && def.energyIncome > 0) {
        const rate = upgraded ? def.energyIncome * POWER_UPGRADE_MULTIPLIER : def.energyIncome;
        return {
            label: `+${formatRate(rate)} energy/s`,
            upgraded,
            boostNote: upgraded ? '↑50% Efficient Power' : null
        };
    }
    return null;
}
