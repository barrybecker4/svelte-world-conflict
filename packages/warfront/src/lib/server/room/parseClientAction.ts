import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { UNIT_TYPES, type UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import { RESEARCH_PROJECTS, type ResearchProjectId } from '#lib/game/constants/researchProjects.js';
import type { CommandKind, WarfrontAction } from '#lib/game/actions/types.js';

const COMMAND_KINDS: CommandKind[] = ['move', 'attackMove', 'attack', 'build', 'assist'];

/** Max ids in one command / stop / builders list — matches configurable per-player unit cap. */
export const MAX_ACTION_ENTITY_IDS = WARFRONT_CONSTANTS.CONFIG.UNIT_CAP.max;

function isFiniteNumber(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}

function isStringArray(v: unknown): v is string[] {
    return Array.isArray(v) && v.every(item => typeof item === 'string') && v.length <= MAX_ACTION_ENTITY_IDS;
}

function isUnitType(v: unknown): v is UnitTypeId {
    return typeof v === 'string' && v in UNIT_TYPES;
}

function isStructureType(v: unknown): v is StructureTypeId {
    return typeof v === 'string' && v in STRUCTURE_TYPES;
}

function isResearchProject(v: unknown): v is ResearchProjectId {
    return typeof v === 'string' && v in RESEARCH_PROJECTS;
}

/** Validate and narrow a client-submitted action; null → room replies Invalid action. */
export function parseClientAction(raw: unknown): WarfrontAction | null {
    if (!raw || typeof raw !== 'object') return null;
    const action = raw as Record<string, unknown>;
    const type = action.type;
    const slotIndex = typeof action.slotIndex === 'number' ? action.slotIndex : null;
    if (slotIndex === null) return null;

    if (type === 'command') {
        const order = action.order as Record<string, unknown> | undefined;
        if (
            isStringArray(action.unitIds) &&
            order &&
            COMMAND_KINDS.includes(order.kind as CommandKind) &&
            isFiniteNumber(order.x) &&
            isFiniteNumber(order.y) &&
            (order.targetId === undefined || typeof order.targetId === 'string')
        ) {
            return {
                type: 'command',
                slotIndex,
                unitIds: action.unitIds,
                order: {
                    kind: order.kind as CommandKind,
                    x: order.x,
                    y: order.y,
                    targetId: order.targetId as string | undefined
                },
                queue: action.queue === true
            };
        }
        return null;
    }

    if (type === 'stop' && isStringArray(action.unitIds)) {
        return { type: 'stop', slotIndex, unitIds: action.unitIds };
    }

    if (type === 'demolish' && isStringArray(action.unitIds) && isStringArray(action.structureIds)) {
        return {
            type: 'demolish',
            slotIndex,
            unitIds: action.unitIds,
            structureIds: action.structureIds
        };
    }

    if (
        type === 'placeStructure' &&
        isStructureType(action.structureType) &&
        isFiniteNumber(action.x) &&
        isFiniteNumber(action.y) &&
        isStringArray(action.builderIds)
    ) {
        return {
            type: 'placeStructure',
            slotIndex,
            structureType: action.structureType,
            x: action.x,
            y: action.y,
            builderIds: action.builderIds,
            queue: action.queue === true
        };
    }

    if (type === 'cancelStructure' && typeof action.structureId === 'string') {
        return { type: 'cancelStructure', slotIndex, structureId: action.structureId };
    }

    if (type === 'queueUnit' && typeof action.structureId === 'string' && isUnitType(action.unitType)) {
        return { type: 'queueUnit', slotIndex, structureId: action.structureId, unitType: action.unitType };
    }

    if (type === 'clearQueue' && typeof action.structureId === 'string') {
        return { type: 'clearQueue', slotIndex, structureId: action.structureId };
    }

    if (type === 'setAutoBuild' && typeof action.structureId === 'string' && isUnitType(action.unitType)) {
        return {
            type: 'setAutoBuild',
            slotIndex,
            structureId: action.structureId,
            unitType: action.unitType
        };
    }

    if (
        type === 'setRally' &&
        typeof action.structureId === 'string' &&
        isFiniteNumber(action.x) &&
        isFiniteNumber(action.y)
    ) {
        return { type: 'setRally', slotIndex, structureId: action.structureId, x: action.x, y: action.y };
    }

    if (
        type === 'setResearchProject' &&
        isResearchProject(action.projectId) &&
        typeof action.active === 'boolean'
    ) {
        return {
            type: 'setResearchProject',
            slotIndex,
            projectId: action.projectId as ResearchProjectId,
            active: action.active
        };
    }

    if (type === 'setHoldFire' && isStringArray(action.structureIds) && typeof action.holdFire === 'boolean') {
        return {
            type: 'setHoldFire',
            slotIndex,
            structureIds: action.structureIds,
            holdFire: action.holdFire
        };
    }

    return null;
}
