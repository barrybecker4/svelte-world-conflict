import { createInitialState } from '../state';
import { withWall } from '../wallGeometry';
import type { BarricadeState } from '../types';

/** Every wall edge is closed except one step the current pawn can still take. */
export function sealExcept(openSouth: { r: number; c: number }): BarricadeState {
    const state = createInitialState();
    for (const row of state.east) row.fill(true);
    for (const row of state.south) row.fill(true);
    state.south[openSouth.r][openSouth.c] = false;
    return state;
}

export function midgamePosition(): BarricadeState {
    let state = createInitialState();
    state.pawns[0][0] = { r: 8, c: 3 };
    state.pawns[0][1] = { r: 9, c: 7 };
    state.pawns[1][0] = { r: 5, c: 3 };
    state.pawns[1][1] = { r: 4, c: 7 };
    state = withWall(state, { orientation: 'horizontal', r: 6, c: 3 });
    state = withWall(state, { orientation: 'vertical', r: 7, c: 5 });
    state = withWall(state, { orientation: 'horizontal', r: 5, c: 6 });
    state.currentPlayer = 0;
    state.phase = 'pawn';
    return state;
}

/** Captured from the pre-optimization chooseAiMove (moveKey + full-window child score). */
export const GOLDEN_SEARCHES: Array<{
    name: string;
    depth: number;
    moveKey: string;
    score: number;
    build: () => BarricadeState;
}> = [
    {
        name: 'initial',
        depth: 1,
        moveKey: '10,3->9,3:horizontal:9:3',
        score: 46,
        build: () => createInitialState()
    },
    {
        name: 'initial',
        depth: 2,
        moveKey: '10,3->8,3:horizontal:9:3',
        score: -6,
        build: () => createInitialState()
    },
    {
        name: 'initial',
        depth: 3,
        moveKey: '10,3->8,3:horizontal:9:2',
        score: 56,
        build: () => createInitialState()
    },
    {
        name: 'midgame',
        depth: 1,
        moveKey: '8,3->7,3:horizontal:9:7',
        score: 46,
        build: midgamePosition
    },
    {
        name: 'midgame',
        depth: 2,
        moveKey: '8,3->7,3:horizontal:9:2',
        score: -8,
        build: midgamePosition
    },
    {
        name: 'midgame',
        depth: 3,
        moveKey: '8,3->7,3:horizontal:9:7',
        score: 48,
        build: midgamePosition
    },
    {
        name: 'sealed',
        depth: 1,
        moveKey: '10,3->9,3:none',
        score: 0,
        build: () => sealExcept({ r: 9, c: 3 })
    },
    {
        name: 'sealed',
        depth: 2,
        moveKey: '10,3->9,3:none',
        score: 0,
        build: () => sealExcept({ r: 9, c: 3 })
    },
    {
        name: 'sealed',
        depth: 3,
        moveKey: '10,3->9,3:none',
        score: 0,
        build: () => sealExcept({ r: 9, c: 3 })
    }
];
