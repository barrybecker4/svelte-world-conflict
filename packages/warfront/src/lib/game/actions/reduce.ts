import { isStationaryArtillery, STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { canStartResearch } from '$lib/game/constants/researchProjects';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import {
    applyCommand,
    applyPlaceStructure,
    canProduce,
    isPlaying,
    ownedStructure,
    ownedUnits
} from '$lib/game/actions/commands';
import { processWarfrontAI } from '$lib/game/ai/WarfrontAI';
import { normalizeAutoBuild } from '$lib/game/maps/normalizeArena';
import { destroyStructure } from '$lib/game/simulation/damage';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';
import { simulateTick } from '$lib/game/simulation/tick';
import { checkWinCondition } from '$lib/game/simulation/winCondition';

function hasCompletedResearchPlant(state: WarfrontState, slotIndex: number): boolean {
    for (const s of Object.values(state.structures)) {
        if (
            s.owner === slotIndex &&
            s.type === 'researchPlant' &&
            isStructureComplete(s) &&
            STRUCTURE_TYPES[s.type].researchRate > 0
        ) {
            return true;
        }
    }
    return false;
}

export function reduceWarfront(state: WarfrontState, action: WarfrontAction): WarfrontState {
    switch (action.type) {
        case 'command':
            applyCommand(state, action.slotIndex, action.unitIds, action.order, action.queue);
            break;
        case 'stop':
            for (const unit of ownedUnits(state, action.slotIndex, action.unitIds)) {
                unit.orders = [];
                unit.path = null;
                unit.targetId = null;
                unit.holdFire = true;
            }
            break;
        case 'placeStructure':
            applyPlaceStructure(
                state,
                action.slotIndex,
                action.structureType,
                action.x,
                action.y,
                action.builderIds,
                action.queue
            );
            break;
        case 'cancelStructure': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (structure && structure.buildProgress < 1 && structure.type !== 'hq') {
                destroyStructure(state, structure, action.slotIndex);
            }
            break;
        }
        case 'queueUnit': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (structure && canProduce(state, structure, action.slotIndex, action.unitType)) {
                structure.buildQueue.push(action.unitType);
            }
            break;
        }
        case 'clearQueue': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (structure) {
                structure.buildQueue = [];
                structure.production = null;
            }
            break;
        }
        case 'setAutoBuild': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (!structure) break;
            structure.autoBuild = normalizeAutoBuild(structure.autoBuild);
            const idx = structure.autoBuild.indexOf(action.unitType);
            if (idx >= 0) {
                structure.autoBuild.splice(idx, 1);
            } else if (canProduce(state, structure, action.slotIndex, action.unitType)) {
                structure.autoBuild.push(action.unitType);
            }
            break;
        }
        case 'setRally': {
            const structure = ownedStructure(state, action.slotIndex, action.structureId);
            if (structure && STRUCTURE_TYPES[structure.type].isFactory) {
                structure.rallyX = action.x;
                structure.rallyY = action.y;
            }
            break;
        }
        case 'setResearchProject': {
            const research = state.research[action.slotIndex];
            if (!research || !isPlaying(state)) break;
            if (!action.active) {
                const idx = research.active.indexOf(action.projectId);
                if (idx >= 0) research.active.splice(idx, 1);
                break;
            }
            if (research.active.includes(action.projectId)) break;
            if (!hasCompletedResearchPlant(state, action.slotIndex)) break;
            if (!canStartResearch(research.unlocked, action.projectId)) break;
            research.active.push(action.projectId);
            break;
        }
        case 'setHoldFire': {
            for (const structureId of action.structureIds) {
                const structure = ownedStructure(state, action.slotIndex, structureId);
                if (
                    structure &&
                    isStationaryArtillery(structure.type) &&
                    isStructureComplete(structure)
                ) {
                    structure.holdFire = action.holdFire;
                    if (action.holdFire) structure.targetId = null;
                }
            }
            break;
        }
        case 'tickFrame':
            processWarfrontAI(state);
            simulateTick(state);
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        default:
            return state;
    }
    state.actionSeq++;
    return state;
}

function applyResign(state: WarfrontState, slotIndex: number): void {
    if (!isPlaying(state)) return;
    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (!player || player.eliminated) return;
    const hq = Object.keys(state.structures)
        .map(id => state.structures[id]!)
        .find(s => s.owner === slotIndex && s.type === 'hq');
    if (hq) {
        destroyStructure(state, hq, slotIndex);
    } else {
        player.eliminated = true;
        checkWinCondition(state);
    }
}
