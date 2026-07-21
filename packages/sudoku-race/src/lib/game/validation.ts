export type CellValidationState = 'given' | 'empty' | 'correct' | 'wrong';

export function cellValidationState(
    value: number,
    solutionValue: number | undefined
): CellValidationState {
    if (value === 0) return 'empty';
    if (solutionValue !== undefined && value === solutionValue) return 'correct';
    return 'wrong';
}

export function emptyValidationGrid(len: number): CellValidationState[][] {
    return Array.from({ length: len }, () => Array.from({ length: len }, () => 'empty' as const));
}

export function validateBoard(
    board: number[][],
    givens: number[][],
    solution: number[][]
): CellValidationState[][] {
    const len = board.length;
    const result: CellValidationState[][] = [];
    for (let r = 0; r < len; r++) {
        const row: CellValidationState[] = [];
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) {
                row.push('given');
            } else {
                row.push(cellValidationState(board[r]![c]!, solution[r]?.[c]));
            }
        }
        result.push(row);
    }
    return result;
}
