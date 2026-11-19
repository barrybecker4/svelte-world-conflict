import {
    RESEARCH_PROJECTS,
    type ResearchProjectId
} from '#lib/game/constants/researchProjects.js';
import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';

export interface ResearchTooltipContent {
    title: string;
    description: string;
    costLine: string;
    prereqLine: string | null;
    stats: string[];
    pros: string | null;
    cons: string | null;
}

const EXPERIMENTAL_PROS_CONS: Partial<
    Record<UnitTypeId, { pros: string; cons: string }>
> = {
    plasmaEngine: {
        pros: 'Longest range, instant laser hits — strong vs single targets and structures.',
        cons: 'Lowest HP of the experimentals, no splash, energy-hungry to build.'
    },
    infernalHowitzer: {
        pros: 'Fireball splash clears clumps; terrifying area impact.',
        cons: 'Slow lobbed shells can miss movers; slowest rate of fire.'
    },
    stormColossus: {
        pros: 'Highest HP and burst damage — a shock brawler up close.',
        cons: 'Shortest range and slow reload among experimentals.'
    }
};

function unitsUnlockedBy(projectId: ResearchProjectId): UnitTypeId[] {
    return (Object.keys(UNIT_TYPES) as UnitTypeId[]).filter(
        id => UNIT_TYPES[id].requiresResearch === projectId
    );
}

function structuresUnlockedBy(projectId: ResearchProjectId): StructureTypeId[] {
    return (Object.keys(STRUCTURE_TYPES) as StructureTypeId[]).filter(
        id => STRUCTURE_TYPES[id].requiresResearch === projectId
    );
}

function weaponLabel(weapon: string, aoe: number): string {
    if (weapon === 'none') return 'None';
    if (weapon === 'arc') return aoe > 0 ? `Arc (AoE ${aoe})` : 'Arc';
    return 'Direct';
}

function unitStatLines(type: UnitTypeId): string[] {
    const def = UNIT_TYPES[type];
    const lines = [
        `${def.name}`,
        `HP ${def.maxHp} · Speed ${def.speed} · Vision ${def.visionRange}`,
        `Cost ${def.massCost} mass / ${def.energyCost} energy · ${def.buildTimeSec}s build`
    ];
    if (def.weapon !== 'none') {
        lines.push(
            `${weaponLabel(def.weapon, def.aoe)} · Range ${def.weaponRange} · Dmg ${def.weaponDamage} / ${def.fireIntervalSec}s`
        );
    }
    return lines;
}

function structureStatLines(type: StructureTypeId): string[] {
    const def = STRUCTURE_TYPES[type];
    const lines = [`${def.name}`, `HP ${def.maxHp} · Vision ${def.visionRange}`];
    if (def.weapon !== 'none') {
        lines.push(
            `${weaponLabel(def.weapon, def.aoe)} · Range ${def.weaponRange} · Dmg ${def.weaponDamage} / ${def.fireIntervalSec}s`
        );
    }
    if (def.shieldPoolMax > 0) {
        lines.push(`Shield pool ${def.shieldPoolMax} · Radius ${def.shieldRadius}`);
    }
    return lines;
}

/** Build rich tooltip copy for a tech-tree node. */
export function researchTooltipContent(projectId: ResearchProjectId): ResearchTooltipContent {
    const project = RESEARCH_PROJECTS[projectId];
    const secondsAtOnePlant = project.cost; // researchRate is 1 pt/s
    const costLine = `Cost ${project.cost} research (~${secondsAtOnePlant}s with 1 plant)`;

    let prereqLine: string | null = null;
    if (project.requires.length > 0) {
        const names = project.requires.map(id => RESEARCH_PROJECTS[id].name);
        prereqLine =
            names.length === 1
                ? `Requires: ${names[0]}`
                : `Requires any of: ${names.join(', ')}`;
    }

    const stats: string[] = [];
    let pros: string | null = null;
    let cons: string | null = null;

    for (const unitId of unitsUnlockedBy(projectId)) {
        stats.push(...unitStatLines(unitId));
        const pc = EXPERIMENTAL_PROS_CONS[unitId];
        if (pc) {
            pros = pc.pros;
            cons = pc.cons;
        }
    }
    for (const structureId of structuresUnlockedBy(projectId)) {
        stats.push(...structureStatLines(structureId));
    }

    // Multi-unit unlock (e.g. Heavy Vehicles): list each without experimental pros/cons
    if (unitsUnlockedBy(projectId).length > 1) {
        pros = null;
        cons = null;
    }

    return {
        title: project.name,
        description: project.description,
        costLine,
        prereqLine,
        stats,
        pros,
        cons
    };
}
