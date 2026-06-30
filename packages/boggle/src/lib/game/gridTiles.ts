export const BOGGLE_DIRS = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1]
] as const;

export function getGridSize(grid: string[][]): number {
    return grid.length;
}

export function cellLetters(cell: string): string {
    if (cell === 'Qu') return 'QU';
    if (cell === 'Th') return 'TH';
    return cell;
}
