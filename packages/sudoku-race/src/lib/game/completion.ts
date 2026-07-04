export function isCompleteAndCorrect(
    board: number[][],
    givens: number[][],
    solution: number[][]
): boolean {
    const len = board.length;
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) continue;
            const v = board[r]![c]!;
            if (v === 0 || v !== solution[r]![c]) return false;
        }
    }
    return true;
}

export function filledPercent(board: number[][], givens: number[][]): number {
    let total = 0;
    let filled = 0;
    const len = board.length;
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (givens[r]![c]! !== 0) continue;
            total++;
            if (board[r]![c]! !== 0) filled++;
        }
    }
    if (total === 0) return 100;
    return Math.round((filled / total) * 100);
}

export function isGivenCell(givens: number[][], row: number, col: number): boolean {
    return givens[row]![col]! !== 0;
}
