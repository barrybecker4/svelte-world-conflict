export const GRID_SIZE = 4;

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

export function cellLetters(cell: string): string {
    if (cell === 'Qu') return 'QU';
    if (cell === 'Th') return 'TH';
    return cell;
}
