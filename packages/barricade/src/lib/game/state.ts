import { emptyEdges } from './edges';
import { HOMES } from './layout';
import type { BarricadeState, Cell } from './types';

export function clonePawns(pawns: [Cell, Cell][]): [Cell, Cell][] {
    return [
        [{ ...pawns[0][0] }, { ...pawns[0][1] }],
        [{ ...pawns[1][0] }, { ...pawns[1][1] }]
    ];
}

export function cloneBarricadeState(state: BarricadeState): BarricadeState {
    return {
        pawns: clonePawns(state.pawns),
        east: state.east.map(row => row.slice()),
        south: state.south.map(row => row.slice()),
        walls: state.walls.map(wall => ({ ...wall })),
        currentPlayer: state.currentPlayer,
        phase: state.phase,
        winner: state.winner
    };
}

export function createInitialState(): BarricadeState {
    const edges = emptyEdges();
    return {
        pawns: [
            [{ ...HOMES[0][0] }, { ...HOMES[0][1] }],
            [{ ...HOMES[1][0] }, { ...HOMES[1][1] }]
        ],
        east: edges.east,
        south: edges.south,
        walls: [],
        currentPlayer: 0,
        phase: 'pawn',
        winner: null
    };
}
