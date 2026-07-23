import { defineTickRoomDurableObject } from 'multiplayer-framework/worker/tickRoomHost';
import type { WarfrontRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import { reduceWarfront } from '$lib/game/actions/reduce';
import type { CommandKind, WarfrontAction } from '$lib/game/actions/types';
import { isWarfrontQuiescent } from '$lib/game/simulation/quiescence';
import { normalizeWarfrontState } from '$lib/game/maps/normalizeArena';
import { UNIT_TYPES, type UnitTypeId } from '$lib/game/constants/unitTypes';
import { STRUCTURE_TYPES, type StructureTypeId } from '$lib/game/constants/structureTypes';
import { RESEARCH_PROJECTS, type ResearchProjectId } from '$lib/game/constants/researchProjects';

export const WarfrontRoom = defineTickRoomDurableObject<WarfrontRoomEnv, GameRecord, WarfrontState, WarfrontAction>({
    roomName: 'WarfrontRoom',
    tickMs: WARFRONT_CONSTANTS.TICK_MS,
    reduce: reduceWarfront,
    isQuiescent: isWarfrontQuiescent,
    createTickAction: () => ({ type: 'tickFrame' }),
    parseClientAction,
    migrateRecord(record) {
        if (record.gameState) {
            normalizeWarfrontState(record.gameState);
        }
    },
    validateResign(record, slotIndex) {
        if (!record.gameState || record.gameState.phase !== 'playing') {
            return { ok: false, status: 400, error: 'Game not active' };
        }
        const player = record.gameState.players.find(p => p.slotIndex === slotIndex);
        if (!player) {
            return { ok: false, status: 400, error: 'Player not found' };
        }
        if (player.eliminated) {
            return { ok: false, status: 400, error: 'Player already eliminated' };
        }
        return { ok: true, action: { type: 'resign', slotIndex } };
    },
    getKvNamespace: env => env.WARFRONT_KV,
    kvKeyPrefix: 'wf_game:',
    getNotifyWorkerUrl: env => env.SHARED_STATE_WORKER_URL
});

const COMMAND_KINDS: CommandKind[] = ['move', 'attackMove', 'attack', 'build', 'assist'];

function isFiniteNumber(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}

function isStringArray(v: unknown): v is string[] {
    return Array.isArray(v) && v.every(item => typeof item === 'string') && v.length <= 400;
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

function parseClientAction(raw: unknown): WarfrontAction | null {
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

    if (
        type === 'setAutoBuild' &&
        typeof action.structureId === 'string' &&
        (action.unitType === null || isUnitType(action.unitType))
    ) {
        return {
            type: 'setAutoBuild',
            slotIndex,
            structureId: action.structureId,
            unitType: action.unitType as UnitTypeId | null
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
        typeof action.structureId === 'string' &&
        (action.projectId === null || isResearchProject(action.projectId))
    ) {
        return {
            type: 'setResearchProject',
            slotIndex,
            structureId: action.structureId,
            projectId: action.projectId as ResearchProjectId | null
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
