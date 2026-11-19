import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import type { StructureState, UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import {
    dist,
    isConstructionBegun,
    isStructureComplete,
    nextEntityId,
    sortedIds
} from '#lib/game/simulation/entityHelpers.js';
import { unblockCells } from '#lib/game/simulation/map/placement.js';
import { checkWinCondition } from '#lib/game/simulation/winCondition.js';
import { alivePlayers, areAllied, isHostile } from '#lib/game/teams/teams.js';

/** Live blast duration (~10Hz). Large lasts 3× for HQ / big shells. */
const EXPLOSION_TICKS = 10;
/** Ticks of no absorption before shield pool starts regenerating (~2s at 10Hz). */
export const SHIELD_QUIET_TICKS_BEFORE_REGEN = 20;
/** Fraction of max pool restored per second while regenerating. */
export const SHIELD_REGEN_PER_SEC = 0.12;

export function spawnExplosion(state: WarfrontState, x: number, y: number, size: 'small' | 'medium' | 'large'): void {
    state.explosions.push({
        id: nextEntityId(state, 'x'),
        x,
        y,
        size,
        ticksRemaining: size === 'large' ? EXPLOSION_TICKS * 3 : EXPLOSION_TICKS
    });
}

/**
 * Strongest covering Shield Generator for a friendly entity (largest remaining pool, then nearest id).
 */
export function findCoveringShield(
    state: WarfrontState,
    owner: number,
    x: number,
    y: number
): StructureState | null {
    let best: StructureState | null = null;
    let bestPool = -1;
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (!areAllied(state, s.owner, owner) || s.type !== 'shieldGenerator') continue;
        if (!isStructureComplete(s)) continue;
        const def = STRUCTURE_TYPES.shieldGenerator;
        if (dist(s.x, s.y, x, y) > def.shieldRadius) continue;
        if (
            s.shieldPool > bestPool ||
            (s.shieldPool === bestPool && (best === null || s.id < best.id))
        ) {
            best = s;
            bestPool = s.shieldPool;
        }
    }
    return best;
}

/** Absorb as much as possible into a covering shield; returns leftover HP damage. */
function absorbThroughShield(
    state: WarfrontState,
    owner: number,
    x: number,
    y: number,
    amount: number
): number {
    if (amount <= 0) return 0;
    const shield = findCoveringShield(state, owner, x, y);
    if (!shield || shield.shieldPool <= 0) return amount;
    const absorbed = Math.min(shield.shieldPool, amount);
    shield.shieldPool -= absorbed;
    shield.shieldQuietTicks = 0;
    return amount - absorbed;
}

export function applyDamageToUnit(state: WarfrontState, unit: UnitState, amount: number, attackerOwner: number): void {
    const leftover = absorbThroughShield(state, unit.owner, unit.x, unit.y, amount);
    if (leftover <= 0) return;
    unit.hp -= leftover;
    if (unit.hp > 0) return;
    destroyUnit(state, unit, attackerOwner);
}

export function applyDamageToStructure(
    state: WarfrontState,
    structure: StructureState,
    amount: number,
    attackerOwner: number
): void {
    // Queued blueprints cannot be damaged until an engineer begins construction.
    if (!isConstructionBegun(structure)) return;
    const leftover = absorbThroughShield(state, structure.owner, structure.x, structure.y, amount);
    if (leftover <= 0) return;
    structure.hp -= leftover;
    if (structure.hp > 0) return;
    destroyStructure(state, structure, attackerOwner);
}

export function destroyUnit(state: WarfrontState, unit: UnitState, attackerOwner: number): void {
    delete state.units[unit.id];
    spawnExplosion(state, unit.x, unit.y, 'small');
    const owner = state.players.find(p => p.slotIndex === unit.owner);
    if (owner) owner.unitsLost++;
    const attacker = state.players.find(p => p.slotIndex === attackerOwner);
    if (attacker && isHostile(state, attackerOwner, unit.owner)) attacker.unitsKilled++;
}

export function destroyStructure(state: WarfrontState, structure: StructureState, attackerOwner: number): void {
    delete state.structures[structure.id];
    spawnExplosion(state, structure.x, structure.y, structure.type === 'hq' ? 'large' : 'medium');
    unblockCells(state, structure.blockedCells);

    const owner = state.players.find(p => p.slotIndex === structure.owner);
    if (owner) owner.structuresLost++;
    const attacker = state.players.find(p => p.slotIndex === attackerOwner);
    if (attacker && isHostile(state, attackerOwner, structure.owner)) attacker.structuresKilled++;

    if (structure.mineId) {
        const mine = state.arena.mines.find(m => m.id === structure.mineId);
        if (mine) mine.extractorId = null;
    }

    if (structure.type === 'hq') {
        eliminatePlayer(state, structure.owner, attackerOwner);
    }
}

export function eliminatePlayer(state: WarfrontState, slotIndex: number, attackerOwner: number): void {
    const player = state.players.find(p => p.slotIndex === slotIndex);
    if (!player || player.eliminated) return;
    player.eliminated = true;
    if (state.gameplaySettings.matchMode === 'ffa') {
        const stillAlive = alivePlayers(state).length;
        if (stillAlive >= 1) player.finishPlace = stillAlive + 1;
    }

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

/** Call when a shield generator becomes complete to fill its pool. */
export function initializeShieldPool(structure: StructureState): void {
    if (structure.type !== 'shieldGenerator') return;
    structure.shieldPool = STRUCTURE_TYPES.shieldGenerator.shieldPoolMax;
    structure.shieldQuietTicks = SHIELD_QUIET_TICKS_BEFORE_REGEN + 1;
}

/** Regen shield pools after a quiet period. */
export function stepShields(state: WarfrontState, dtSec: number): void {
    const maxPool = STRUCTURE_TYPES.shieldGenerator.shieldPoolMax;
    for (const id of sortedIds(state.structures)) {
        const s = state.structures[id]!;
        if (s.type !== 'shieldGenerator' || !isStructureComplete(s)) continue;
        s.shieldQuietTicks += 1;
        if (s.shieldPool >= maxPool) continue;
        if (s.shieldQuietTicks <= SHIELD_QUIET_TICKS_BEFORE_REGEN) continue;
        s.shieldPool = Math.min(maxPool, s.shieldPool + maxPool * SHIELD_REGEN_PER_SEC * dtSec);
    }
}
