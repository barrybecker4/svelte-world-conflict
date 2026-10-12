import { evaluate } from '../evaluation';
import { isHome, opponentSeat, sameCell, WIN_SCORE } from '../layout';
import { cloneBarricadeState } from '../state';
import { setWallPresent } from '../wallGeometry';
import type { BarricadeState, Cell, FullMove, Phase, Seat, Wall } from '../types';
import {
    computeZobrist,
    xorPawn,
    xorPhase,
    xorSide,
    xorWallEdges,
    xorWinner
} from './zobrist';

export type TtFlag = 'exact' | 'lower' | 'upper';

export interface TtEntry {
    depth: number;
    score: number;
    flag: TtFlag;
}

export interface SearchContext {
    state: BarricadeState;
    key: bigint;
    evalMemo: Map<bigint, number>;
    wallMemo: Map<bigint, Wall[]>;
    tt: Map<bigint, TtEntry>;
    nodes: number;
    onStep?: () => void;
}

export interface UndoFull {
    kind: 'full';
    seat: Seat;
    pawnIndex: number;
    from: Cell;
    to: Cell;
    prevPhase: Phase;
    prevWinner: Seat | null;
    prevPlayer: Seat;
    wall: Wall | null;
    wallPlaced: boolean;
}

export interface UndoPawnStep {
    kind: 'pawn';
    seat: Seat;
    pawnIndex: number;
    from: Cell;
    to: Cell;
    prevPhase: Phase;
    prevWinner: Seat | null;
}

export function createSearchContext(state: BarricadeState, onStep?: () => void): SearchContext {
    const scratch = cloneBarricadeState(state);
    return {
        state: scratch,
        key: computeZobrist(scratch),
        evalMemo: new Map(),
        wallMemo: new Map(),
        tt: new Map(),
        nodes: 0,
        onStep
    };
}

export function tickSearch(ctx: SearchContext): void {
    ctx.nodes += 1;
    if (ctx.onStep && (ctx.nodes & 31) === 0) ctx.onStep();
}

function setPhase(ctx: SearchContext, phase: Phase): void {
    ctx.key = xorPhase(ctx.key, ctx.state.phase);
    ctx.state.phase = phase;
    ctx.key = xorPhase(ctx.key, phase);
}

function setWinner(ctx: SearchContext, winner: Seat | null): void {
    ctx.key = xorWinner(ctx.key, ctx.state.winner);
    ctx.state.winner = winner;
    ctx.key = xorWinner(ctx.key, winner);
}

function setPlayer(ctx: SearchContext, player: Seat): void {
    if (ctx.state.currentPlayer === player) return;
    ctx.key = xorSide(ctx.key);
    ctx.state.currentPlayer = player;
}

function movePawn(ctx: SearchContext, seat: Seat, pawnIndex: number, from: Cell, to: Cell): void {
    ctx.key = xorPawn(ctx.key, seat, from.r, from.c);
    ctx.state.pawns[seat][pawnIndex] = { r: to.r, c: to.c };
    ctx.key = xorPawn(ctx.key, seat, to.r, to.c);
}

/** Pawn step only: win → done; otherwise stay as mover in wall phase. */
export function makePawnStep(ctx: SearchContext, from: Cell, to: Cell): UndoPawnStep {
    const state = ctx.state;
    const seat = state.currentPlayer;
    const pawnIndex = state.pawns[seat].findIndex(pawn => sameCell(pawn, from));
    const undo: UndoPawnStep = {
        kind: 'pawn',
        seat,
        pawnIndex,
        from: { r: from.r, c: from.c },
        to: { r: to.r, c: to.c },
        prevPhase: state.phase,
        prevWinner: state.winner
    };
    movePawn(ctx, seat, pawnIndex, from, to);
    if (isHome(opponentSeat(seat), to)) {
        setWinner(ctx, seat);
        setPhase(ctx, 'done');
    } else {
        setPhase(ctx, 'wall');
    }
    return undo;
}

export function unmakePawnStep(ctx: SearchContext, undo: UndoPawnStep): void {
    movePawn(ctx, undo.seat, undo.pawnIndex, undo.to, undo.from);
    setPhase(ctx, undo.prevPhase);
    setWinner(ctx, undo.prevWinner);
}

/**
 * Trusted full move from the candidate generator.
 * wall:null means pass the turn (win already handled, or no legal wall).
 */
export function makeFullMove(ctx: SearchContext, move: FullMove): UndoFull {
    const state = ctx.state;
    const seat = state.currentPlayer;
    const pawnIndex = state.pawns[seat].findIndex(pawn => sameCell(pawn, move.from));
    const undo: UndoFull = {
        kind: 'full',
        seat,
        pawnIndex,
        from: { r: move.from.r, c: move.from.c },
        to: { r: move.to.r, c: move.to.c },
        prevPhase: state.phase,
        prevWinner: state.winner,
        prevPlayer: seat,
        wall: move.wall,
        wallPlaced: false
    };
    movePawn(ctx, seat, pawnIndex, move.from, move.to);
    if (isHome(opponentSeat(seat), move.to)) {
        setWinner(ctx, seat);
        setPhase(ctx, 'done');
        return undo;
    }
    if (move.wall) {
        setWallPresent(state, move.wall, true);
        state.walls.push(move.wall);
        ctx.key = xorWallEdges(ctx.key, move.wall);
        undo.wallPlaced = true;
    }
    setPhase(ctx, 'pawn');
    setPlayer(ctx, opponentSeat(seat));
    return undo;
}

export function unmakeFullMove(ctx: SearchContext, undo: UndoFull): void {
    const state = ctx.state;
    if (undo.wallPlaced && undo.wall) {
        state.walls.pop();
        setWallPresent(state, undo.wall, false);
        ctx.key = xorWallEdges(ctx.key, undo.wall);
    }
    setPlayer(ctx, undo.prevPlayer);
    setPhase(ctx, undo.prevPhase);
    setWinner(ctx, undo.prevWinner);
    movePawn(ctx, undo.seat, undo.pawnIndex, undo.to, undo.from);
}

export function evaluateCached(ctx: SearchContext): number {
    const state = ctx.state;
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    const hit = ctx.evalMemo.get(ctx.key);
    if (hit !== undefined) return hit;
    const score = evaluate(state);
    ctx.evalMemo.set(ctx.key, score);
    return score;
}
