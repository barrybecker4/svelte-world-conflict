import { cloneEdges } from './edges';
import { isHome, opponentSeat, sameCell } from './layout';
import { legalPawnDestinations } from './movement';
import { clonePawns } from './state';
import { hasLegalWall, wallIssue, withWall } from './walls';
import type { BarricadeState, Cell, FullMove, Seat, Wall } from './types';

function passTurn(state: BarricadeState): BarricadeState {
    return {
        ...state,
        currentPlayer: opponentSeat(state.currentPlayer),
        phase: 'pawn'
    };
}

/** End the wall step without placing one. A win is already finished before this step. */
export function skipWall(state: BarricadeState): BarricadeState {
    if (state.phase !== 'wall' || state.winner !== null) {
        throw new Error('It is not time to skip a wall');
    }
    return passTurn(state);
}

function stepPawn(state: BarricadeState, from: Cell, to: Cell): BarricadeState {
    const player = state.currentPlayer;
    const pawns = clonePawns(state.pawns);
    const pawnIndex = pawns[player].findIndex(pawn => sameCell(pawn, from));
    pawns[player][pawnIndex] = { r: to.r, c: to.c };
    const edges = cloneEdges(state);
    const win = isHome(opponentSeat(player), to);
    return {
        pawns,
        east: edges.east,
        south: edges.south,
        walls: state.walls.slice(),
        currentPlayer: player,
        phase: win ? 'done' : 'wall',
        winner: win ? player : null
    };
}

export function applyPawnMove(state: BarricadeState, from: Cell, to: Cell): BarricadeState {
    if (state.phase !== 'pawn' || state.winner !== null) {
        throw new Error('It is not time to move a pawn');
    }
    const dests = legalPawnDestinations(state, from);
    if (!dests.some(cell => sameCell(cell, to))) {
        throw new Error('Illegal pawn move');
    }
    const stepped = stepPawn(state, from, to);
    if (stepped.phase === 'done') return stepped;
    if (!hasLegalWall(stepped)) return passTurn(stepped);
    return stepped;
}

export function applyWall(state: BarricadeState, wall: Wall): BarricadeState {
    if (state.phase !== 'wall' || state.winner !== null) {
        throw new Error('It is not time to place a wall');
    }
    const issue = wallIssue(state, wall);
    if (issue) throw new Error(`Illegal wall: ${issue}`);
    return passTurn(withWall(state, wall));
}

export function applyFullMove(state: BarricadeState, move: FullMove): BarricadeState {
    const stepped = applyPawnMove(state, move.from, move.to);
    if (stepped.phase !== 'wall') return stepped;
    if (!move.wall) throw new Error('A wall is required');
    return applyWall(stepped, move.wall);
}

export function isLegalFullMove(state: BarricadeState, move: FullMove): boolean {
    if (state.phase !== 'pawn' || state.winner !== null) return false;
    const dests = legalPawnDestinations(state, move.from);
    if (!dests.some(cell => sameCell(cell, move.to))) return false;
    const stepped = stepPawn(state, move.from, move.to);
    if (stepped.winner !== null) return move.wall === null;
    if (move.wall === null) return !hasLegalWall(stepped);
    return wallIssue(stepped, move.wall) === null;
}
