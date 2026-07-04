export type CellValidationState = 'given' | 'empty' | 'correct' | 'wrong';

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
            } else if (board[r]![c]! === 0) {
                row.push('empty');
            } else if (board[r]![c] === solution[r]![c]) {
                row.push('correct');
            } else {
                row.push('wrong');
            }
        }
        result.push(row);
    }
    return result;
}
