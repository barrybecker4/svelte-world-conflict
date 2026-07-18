import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { nextEntityId } from '$lib/game/simulation/entityHelpers';
import { unblockCells } from '$lib/game/simulation/placement';
import { checkWinCondition } from '$lib/game/simulation/winCondition';

const EXPLOSION_TICKS = 6;

export function spawnExplosion(state: WarfrontState, x: number, y: number, size: 'small' | 'medium' | 'large'): void {
    state.explosions.push({
        id: nextEntityId(state, 'x'),
        x,
        y,
        size,
        // HQ blasts last longer so the kill is visible through the victory beat.
        ticksRemaining: size === 'large' ? EXPLOSION_TICKS * 3 : EXPLOSION_TICKS
    });
}

export function applyDamageToUnit(state: WarfrontState, unit: UnitState, amount: number, attackerOwner: number): void {
    unit.hp -= amount;
    if (unit.hp > 0) return;
    destroyUnit(state, unit, attackerOwner);
}

export function applyDamageToStructure(
    state: WarfrontState,
    structure: StructureState,
    amount: number,
    attackerOwner: number
): void {
    structure.hp -= amount;
    if (structure.hp > 0) return;
    destroyStructure(state, structure, attackerOwner);
}

function destroyUnit(state: WarfrontState, unit: UnitState, attackerOwner: number): void {
    delete state.units[unit.id];
    spawnExplosion(state, unit.x, unit.y, 'small');
    const owner = state.players.find(p => p.slotIndex === unit.owner);
    if (owner) owner.unitsLost++;
    const attacker = state.players.find(p => p.slotIndex === attackerOwner);
    if (attacker && attackerOwner !== unit.owner) attacker.unitsKilled++;
}

export function destroyStructure(state: WarfrontState, structure: StructureState, attackerOwner: number): void {
    delete state.structures[structure.id];
    spawnExplosion(state, structure.x, structure.y, structure.type === 'hq' ? 'large' : 'medium');
    unblockCells(state, structure.blockedCells);

    if (structure.mineId) {
        const mine = state.arena.mines.find(m => m.id === structure.mineId);
        if (mine) mine.extractorId = null;
    }

    if (structure.type === 'hq') {
        eliminatePlayer(state, structure.owner, attackerOwner);
    }
}

/** HQ destroyed: the player is out and everything they own goes up in a cascade. */
function eliminatePlayer(state: WarfrontState, slotIndex: number, attackerOwner: number): void {
    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (!player || player.eliminated) return;
    player.eliminated = true;

    for (const id of Object.keys(state.units)) {
        const unit = state.units[id]!;
        if (unit.owner !== slotIndex) continue;
        destroyUnit(state, unit, attackerOwner);
    }
    for (const id of Object.keys(state.structures)) {
        const structure = state.structures[id]!;
        if (structure.owner !== slotIndex || structure.type === 'hq') continue;
        destroyStructure(state, structure, attackerOwner);
    }

    checkWinCondition(state);
}
