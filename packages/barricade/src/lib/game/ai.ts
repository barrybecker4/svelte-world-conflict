import type { AiDifficulty, BarricadeState, FullMove, Seat, Wall } from './types';
import {
    applyFullMove,
    applyPawnMove,
    evaluate,
    legalPawnDestinations,
    legalWalls,
    opponentPathWalls,
    pathLengths,
    pathStats,
    shortestFirstSteps,
    wallShapeIssue,
    UNREACHABLE,
    WIN_SCORE
} from './rules';

const CANDIDATE_CAP = 5;
const WALLS_PER_STEP = 4;

export function depthFor(difficulty: AiDifficulty): number {
    if (difficulty === 'easy') return 1;
    if (difficulty === 'hard') return 3;
    return 2;
}

function moveKey(move: FullMove): string {
    const wall = move.wall ? `${move.wall.orientation}:${move.wall.r}:${move.wall.c}` : 'none';
    return `${move.from.r},${move.from.c}->${move.to.r},${move.to.c}:${wall}`;
}

function raceShift(before: ReturnType<typeof pathStats>, after: ReturnType<typeof pathStats>): number {
    return (
        26 * (after.shortest - before.shortest) +
        20 * (after.second - before.second) +
        8 * (after.furthest - before.furthest)
    );
}

function setWall(state: BarricadeState, wall: Wall, present: boolean) {
    if (wall.orientation === 'vertical') {
        state.east[wall.r][wall.c] = present;
        state.east[wall.r + 1][wall.c] = present;
    } else {
        state.south[wall.r][wall.c] = present;
        state.south[wall.r][wall.c + 1] = present;
    }
}

function rankWalls(scored: { wall: Wall; value: number }[]): Wall[] {
    scored.sort((a, b) => b.value - a.value);
    return scored.slice(0, WALLS_PER_STEP).map(entry => entry.wall);
}

function scoreWall(
    state: BarricadeState,
    wall: Wall,
    mover: Seat,
    ownBefore: ReturnType<typeof pathStats>,
    oppBefore: ReturnType<typeof pathStats>
): { wall: Wall; value: number } | null {
    if (wallShapeIssue(state, wall) !== null) return null;
    const opponent = (1 - mover) as Seat;
    setWall(state, wall, true);
    let ownLengths: number[];
    let oppLengths: number[];
    try {
        ownLengths = pathLengths(state, mover);
        oppLengths = pathLengths(state, opponent);
    } finally {
        setWall(state, wall, false);
    }
    if (ownLengths.some(length => length >= UNREACHABLE) || oppLengths.some(length => length >= UNREACHABLE)) {
        return null;
    }
    const value = raceShift(oppBefore, pathStats(oppLengths)) - raceShift(ownBefore, pathStats(ownLengths));
    return { wall, value };
}

function wallBaselines(state: BarricadeState, mover: Seat) {
    const opponent = (1 - mover) as Seat;
    return {
        ownBefore: pathStats(pathLengths(state, mover)),
        oppBefore: pathStats(pathLengths(state, opponent))
    };
}

/** Prefer walls that lengthen the opponent, then walls already ordered along the busiest path. */
function wallsForStep(state: BarricadeState, mover: Seat): Wall[] {
    const { ownBefore, oppBefore } = wallBaselines(state, mover);
    const scored: { wall: Wall; value: number }[] = [];
    for (const wall of opponentPathWalls(state, mover)) {
        const scoredWall = scoreWall(state, wall, mover, ownBefore, oppBefore);
        if (scoredWall) scored.push(scoredWall);
    }
    return rankWalls(scored);
}

async function wallsForStepCoop(state: BarricadeState, mover: Seat, tick: () => Promise<void>): Promise<Wall[]> {
    const { ownBefore, oppBefore } = wallBaselines(state, mover);
    const scored: { wall: Wall; value: number }[] = [];
    for (const wall of opponentPathWalls(state, mover)) {
        await tick();
        const scoredWall = scoreWall(state, wall, mover, ownBefore, oppBefore);
        if (scoredWall) scored.push(scoredWall);
    }
    return rankWalls(scored);
}

function wallChoices(state: BarricadeState, mover: Seat): Wall[] {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    const onPaths = wallsForStep(state, mover);
    if (onPaths.length > 0) return onPaths;
    return legalWalls(state).slice(0, 1);
}

function fallbackMove(state: BarricadeState): FullMove | null {
    const player = state.currentPlayer;
    for (const pawn of state.pawns[player]) {
        for (const to of legalPawnDestinations(state, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                return { from, to, wall: null };
            }
            const walls = wallChoices(stepped, player);
            if (walls.length > 0) return { from, to, wall: walls[0] };
            return { from, to, wall: null };
        }
    }
    return null;
}

export function generateCandidates(state: BarricadeState): FullMove[] {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();
    const push = (move: FullMove) => {
        const key = moveKey(move);
        if (seen.has(key)) return;
        seen.add(key);
        raw.push(move);
    };

    for (const pawn of state.pawns[player]) {
        for (const to of shortestFirstSteps(state, player, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                push({ from, to, wall: null });
                continue;
            }
            const walls = wallChoices(stepped, player);
            if (walls.length === 0) push({ from, to, wall: null });
            else for (const wall of walls) push({ from, to, wall });
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }

    const ranked = raw
        .map(move => ({ move, score: evaluate(applyFullMove(state, move)) }))
        .sort((a, b) => (player === 0 ? b.score - a.score : a.score - b.score));
    return ranked.slice(0, CANDIDATE_CAP).map(entry => entry.move);
}

function minimax(state: BarricadeState, depth: number, alpha: number, beta: number): number {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluate(state);
    const moves = generateCandidates(state);
    if (moves.length === 0) return evaluate(state);
    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        return best;
    }
    let best = Infinity;
    for (const move of moves) {
        const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    return best;
}

export function chooseAiMove(state: BarricadeState, depth: number): FullMove {
    const moves = generateCandidates(state);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        return fallback;
    }
    const maximizing = state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (const move of moves) {
        const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
    }
    return best;
}

/**
 * How full the thinking bar should be.
 * Preparing creeps toward 15%. Each root move then fills an equal slice of the rest,
 * creeping inside that slice so the bar keeps moving during a long branch.
 */
export function aiThinkingFraction(
    phase: 'preparing' | 'searching',
    steps: number,
    rootIndex: number,
    rootCount: number
): number {
    if (phase === 'preparing') {
        return 0.15 * (1 - 1 / (1 + steps / 24));
    }
    const count = Math.max(1, rootCount);
    const slice = 0.85 / count;
    const creep = 1 - 1 / (1 + steps / 20);
    return Math.min(0.99, 0.15 + rootIndex * slice + creep * slice);
}

function cloneState(state: BarricadeState): BarricadeState {
    return {
        pawns: [
            [{ ...state.pawns[0][0] }, { ...state.pawns[0][1] }],
            [{ ...state.pawns[1][0] }, { ...state.pawns[1][1] }]
        ],
        east: state.east.map(row => row.slice()),
        south: state.south.map(row => row.slice()),
        walls: state.walls.map(wall => ({ ...wall })),
        currentPlayer: state.currentPlayer,
        phase: state.phase,
        winner: state.winner
    };
}

function yieldToPaint(): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, 0));
}

async function wallChoicesCoop(state: BarricadeState, mover: Seat, tick: () => Promise<void>): Promise<Wall[]> {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    const onPaths = await wallsForStepCoop(state, mover, tick);
    if (onPaths.length > 0) return onPaths;
    return legalWalls(state).slice(0, 1);
}

async function generateCandidatesCoop(state: BarricadeState, tick: () => Promise<void>): Promise<FullMove[]> {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();
    const push = (move: FullMove) => {
        const key = moveKey(move);
        if (seen.has(key)) return;
        seen.add(key);
        raw.push(move);
    };

    for (const pawn of state.pawns[player]) {
        for (const to of shortestFirstSteps(state, player, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                push({ from, to, wall: null });
                continue;
            }
            const walls = await wallChoicesCoop(stepped, player, tick);
            if (walls.length === 0) push({ from, to, wall: null });
            else for (const wall of walls) push({ from, to, wall });
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }

    const ranked = raw
        .map(move => ({ move, score: evaluate(applyFullMove(state, move)) }))
        .sort((a, b) => (player === 0 ? b.score - a.score : a.score - b.score));
    return ranked.slice(0, CANDIDATE_CAP).map(entry => entry.move);
}

async function minimaxCoop(
    state: BarricadeState,
    depth: number,
    alpha: number,
    beta: number,
    tick: () => Promise<void>
): Promise<number> {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluate(state);
    const moves = await generateCandidatesCoop(state, tick);
    if (moves.length === 0) return evaluate(state);
    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            await tick();
            const score = await minimaxCoop(applyFullMove(state, move), depth - 1, alpha, beta, tick);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        return best;
    }
    let best = Infinity;
    for (const move of moves) {
        await tick();
        const score = await minimaxCoop(applyFullMove(state, move), depth - 1, alpha, beta, tick);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    return best;
}

/** Same search as chooseAiMove, yielding so the UI can paint a thinking bar. */
export async function chooseAiMoveAsync(
    state: BarricadeState,
    depth: number,
    onProgress: (fraction: number) => void
): Promise<FullMove> {
    const local = cloneState(state);
    let phase: 'preparing' | 'searching' = 'preparing';
    let steps = 0;
    let rootIndex = 0;
    let rootCount = 1;
    let sinceYield = 0;

    const report = () => onProgress(aiThinkingFraction(phase, steps, rootIndex, rootCount));
    const tick = async () => {
        steps += 1;
        report();
        sinceYield += 1;
        if (sinceYield >= 4) {
            sinceYield = 0;
            await yieldToPaint();
        }
    };

    onProgress(0);
    await yieldToPaint();

    const moves = await generateCandidatesCoop(local, tick);
    if (moves.length === 0) {
        const fallback = fallbackMove(local);
        if (!fallback) throw new Error('No legal move');
        onProgress(1);
        return fallback;
    }

    phase = 'searching';
    rootCount = moves.length;
    steps = 0;
    report();
    await yieldToPaint();

    const maximizing = local.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (let i = 0; i < moves.length; i++) {
        rootIndex = i;
        steps = 0;
        report();
        const move = moves[i];
        const score = await minimaxCoop(applyFullMove(local, move), depth - 1, alpha, beta, tick);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
        rootIndex = i + 1;
        steps = 0;
        report();
        await yieldToPaint();
    }
    onProgress(1);
    return best;
}
