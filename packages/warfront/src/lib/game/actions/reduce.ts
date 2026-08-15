import { isStationaryArtillery, STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { WARFRONT_CONSTANTS } from '$lib/game/constants/gameConstants';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { applyCommand } from '$lib/game/actions/applyCommand';
import { applyClearQueue, applyDemolish } from '$lib/game/actions/demolish';
import { canProduce, isPlaying, ownedStructure, ownedUnits } from '$lib/game/actions/ownership';
import { applyPlaceStructure } from '$lib/game/actions/placeStructure';
import { processWarfrontAI } from '$lib/game/ai/WarfrontAI';
import { normalizeAutoBuild } from '$lib/game/maps/normalizeArena';
import { setResearchActive } from '$lib/game/research/researchPlant';
import { destroyStructure } from '$lib/game/simulation/combat/damage';
import { isStructureComplete } from '$lib/game/simulation/entityHelpers';
import {
    beginTickPathfindBudget,
    endTickPathfindBudget
} from '$lib/game/simulation/map/pathfindBudget';
import { simulateTick } from '$lib/game/simulation/tick';
import { checkWinCondition } from '$lib/game/simulation/winCondition';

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
        case 'demolish':
            applyDemolish(state, action.slotIndex, action.unitIds, action.structureIds);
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
                applyDemolish(state, action.slotIndex, [], [structure.id]);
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
        case 'clearQueue':
            applyClearQueue(state, action.slotIndex, action.structureId);
            break;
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
            setResearchActive(state, action.slotIndex, action.projectId, action.active);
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
        case 'setGameSpeed': {
            const humans = state.players.filter(p => !p.isAI).length;
            if (humans !== 1) break;
            const speedCfg = WARFRONT_CONSTANTS.CONFIG.GAME_SPEED;
            state.gameplaySettings.gameSpeed = Math.min(
                speedCfg.max,
                Math.max(speedCfg.min, action.gameSpeed)
            );
            break;
        }
        case 'tickFrame':
            beginTickPathfindBudget();
            try {
                processWarfrontAI(state);
                simulateTick(state);
            } finally {
                endTickPathfindBudget();
            }
            break;
        case 'resign':
            applyResign(state, action.slotIndex);
            break;
        case 'idleTimeout':
            state.phase = 'finished';
            state.endReason = 'idle_timeout';
            state.winnerId = undefined;
            state.winnerTeamId = undefined;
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
