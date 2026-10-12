import { pathStats, raceShift, type PathStats } from '../evaluation';
import { opponentPathWalls, pathLengths } from '../paths';
import { opponentSeat, UNREACHABLE } from '../layout';
import { legalWalls, wallShapeIssue } from '../walls';
import { setWallPresent } from '../wallGeometry';
import type { BarricadeState, Seat, Wall } from '../types';
import type { SearchContext } from './scratch';

const WALLS_PER_STEP = 4;

function wallBaselines(state: BarricadeState, mover: Seat): { ownBefore: PathStats; oppBefore: PathStats } {
    const opponent = opponentSeat(mover);
    return {
        ownBefore: pathStats(pathLengths(state, mover)),
        oppBefore: pathStats(pathLengths(state, opponent))
    };
}

function rankWalls(scored: { wall: Wall; value: number }[]): Wall[] {
    scored.sort((a, b) => b.value - a.value);
    return scored.slice(0, WALLS_PER_STEP).map(entry => entry.wall);
}

function scoreWall(
    state: BarricadeState,
    wall: Wall,
    mover: Seat,
    ownBefore: PathStats,
    oppBefore: PathStats
): { wall: Wall; value: number } | null {
    if (wallShapeIssue(state, wall) !== null) return null;
    const opponent = opponentSeat(mover);
    setWallPresent(state, wall, true);
    let ownLengths: number[];
    let oppLengths: number[];
    try {
        ownLengths = pathLengths(state, mover);
        oppLengths = pathLengths(state, opponent);
    } finally {
        setWallPresent(state, wall, false);
    }
    if (ownLengths.some(length => length >= UNREACHABLE) || oppLengths.some(length => length >= UNREACHABLE)) {
        return null;
    }
    const value = raceShift(oppBefore, pathStats(oppLengths)) - raceShift(ownBefore, pathStats(ownLengths));
    return { wall, value };
}

function pickWallsForStep(state: BarricadeState, mover: Seat): Wall[] {
    const { ownBefore, oppBefore } = wallBaselines(state, mover);
    const scored: { wall: Wall; value: number }[] = [];
    for (const wall of opponentPathWalls(state, mover)) {
        const scoredWall = scoreWall(state, wall, mover, ownBefore, oppBefore);
        if (scoredWall) scored.push(scoredWall);
    }
    return rankWalls(scored);
}

function pickWallsForStepAsync(
    state: BarricadeState,
    mover: Seat,
    tick: () => void | Promise<void>
): Promise<Wall[]> {
    return (async () => {
        const { ownBefore, oppBefore } = wallBaselines(state, mover);
        const scored: { wall: Wall; value: number }[] = [];
        for (const wall of opponentPathWalls(state, mover)) {
            await tick();
            const scoredWall = scoreWall(state, wall, mover, ownBefore, oppBefore);
            if (scoredWall) scored.push(scoredWall);
        }
        return rankWalls(scored);
    })();
}

export function wallChoices(state: BarricadeState, mover: Seat, ctx?: SearchContext): Wall[] {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    if (ctx) {
        const cached = ctx.wallMemo.get(ctx.key);
        if (cached) return cached.map(wall => ({ ...wall }));
    }
    const onPaths = pickWallsForStep(state, mover);
    const result = onPaths.length > 0 ? onPaths : legalWalls(state).slice(0, 1);
    if (ctx) {
        ctx.wallMemo.set(
            ctx.key,
            result.map(wall => ({ ...wall }))
        );
    }
    return result;
}

export async function wallChoicesAsync(
    state: BarricadeState,
    mover: Seat,
    tick: () => void | Promise<void>,
    ctx?: SearchContext
): Promise<Wall[]> {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    if (ctx) {
        const cached = ctx.wallMemo.get(ctx.key);
        if (cached) return cached.map(wall => ({ ...wall }));
    }
    const onPaths = await pickWallsForStepAsync(state, mover, tick);
    const result = onPaths.length > 0 ? onPaths : legalWalls(state).slice(0, 1);
    if (ctx) {
        ctx.wallMemo.set(
            ctx.key,
            result.map(wall => ({ ...wall }))
        );
    }
    return result;
}
