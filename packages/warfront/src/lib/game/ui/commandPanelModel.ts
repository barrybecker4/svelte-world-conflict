import { isStationaryArtillery, STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import {
    EXTRACTION_UPGRADE_MULTIPLIER,
    POWER_UPGRADE_MULTIPLIER,
    RESEARCH_PROJECTS,
    type ResearchProjectId
} from '#lib/game/constants/researchProjects.js';
import { canStartResearch, hasResearch, isEconomyUpgradeActive } from '#lib/game/constants/researchEligibility.js';
import type { StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { formatRate } from '#lib/game/ui/economyDisplay.js';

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

export interface DemolishSelection {
    unitIds: string[];
    structureIds: string[];
}

/** Owned units and non-HQ structures in the selection that can be demolished. */
export function demolishSelection(
    state: WarfrontState,
    ids: Set<string>,
    localSlotIndex: number | null
): DemolishSelection | null {
    if (localSlotIndex === null || ids.size === 0) return null;

    const unitIds: string[] = [];
    const structureIds: string[] = [];
    for (const id of ids) {
        const unit = state.units[id];
        if (unit) {
            if (unit.owner === localSlotIndex) unitIds.push(id);
            continue;
        }
        const structure = state.structures[id];
        if (structure && structure.owner === localSlotIndex && structure.type !== 'hq') {
            structureIds.push(id);
        }
    }
    if (unitIds.length === 0 && structureIds.length === 0) return null;
    return { unitIds, structureIds };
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

export function isStructureBuildable(
    type: StructureTypeId,
    unlocked: ReadonlySet<ResearchProjectId>
): boolean {
    const req = STRUCTURE_TYPES[type].requiresResearch;
    return req === null || hasResearch(unlocked, req);
}

export interface StructureLockInfo {
    projectId: ResearchProjectId;
    projectName: string;
    status: 'researching' | 'available' | 'needsPrereq';
    /** Any one of these must be researched first (only for needsPrereq). */
    prereqNames: string[];
}

/** What research unlocks a structure, or null when it is already buildable. */
export function structureLockInfo(
    type: StructureTypeId,
    unlocked: ReadonlySet<ResearchProjectId>,
    researchingIds: ReadonlySet<string> = new Set()
): StructureLockInfo | null {
    const projectId = STRUCTURE_TYPES[type].requiresResearch;
    if (projectId === null || hasResearch(unlocked, projectId)) return null;
    const project = RESEARCH_PROJECTS[projectId];
    const base = { projectId, projectName: project.name, prereqNames: [] };
    if (researchingIds.has(projectId)) return { ...base, status: 'researching' };
    if (canStartResearch(unlocked, projectId)) return { ...base, status: 'available' };
    return {
        ...base,
        status: 'needsPrereq',
        prereqNames: project.requires.map(id => RESEARCH_PROJECTS[id].name)
    };
}

export function structureLockLabel(info: StructureLockInfo): string {
    return info.status === 'researching' ? `Researching ${info.projectName}` : `Needs ${info.projectName}`;
}

export function structureLockTooltip(structureName: string, info: StructureLockInfo): string {
    if (info.status === 'researching') {
        return `${structureName} — unlocks when ${info.projectName} research completes`;
    }
    if (info.status === 'available') {
        return `${structureName} — research ${info.projectName} in the tech tree to unlock`;
    }
    return `${structureName} — research ${info.projectName} to unlock (requires ${info.prereqNames.join(' or ')} first)`;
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
