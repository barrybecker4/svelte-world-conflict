import { DEFAULT_BOARD_SIZE, type BoardSize } from './constants';

/** Standard 4×4 letter-dice faces (same distribution as the Hasbro Boggle boxed game). */
export const BOGGLE_DICE: readonly (readonly string[])[] = [
    ['A', 'A', 'E', 'E', 'G', 'N'],
    ['A', 'B', 'B', 'J', 'O', 'O'],
    ['A', 'C', 'H', 'O', 'P', 'S'],
    ['A', 'F', 'F', 'K', 'P', 'S'],
    ['A', 'O', 'O', 'O', 'T', 'T'],
    ['B', 'I', 'J', 'O', 'Qu', 'X'],
    ['C', 'I', 'M', 'O', 'T', 'U'],
    ['D', 'E', 'I', 'L', 'R', 'X'],
    ['D', 'E', 'L', 'R', 'V', 'Y'],
    ['D', 'I', 'S', 'T', 'T', 'Y'],
    ['E', 'E', 'G', 'H', 'W', 'T'],
    ['E', 'I', 'O', 'S', 'S', 'T'],
    ['E', 'L', 'R', 'T', 'T', 'Y'],
    ['G', 'K', 'Qu', 'W', 'Th', 'W'],
    ['H', 'I', 'N', 'P', 'R', 'S'],
    ['H', 'L', 'N', 'N', 'R', 'Z']
] as const;

export interface ShakeResult {
    grid: string[][];
    diceSeed: number;
}

function mulberry32(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t += 0x6d2b79f5;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

function shuffleInPlace<T>(arr: T[], rand: () => number): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [arr[i], arr[j]] = [arr[j]!, arr[i]!];
    }
}

export function shakeBoard(seed?: number, boardSize: BoardSize = DEFAULT_BOARD_SIZE): ShakeResult {
    const diceSeed = seed ?? Math.floor(Math.random() * 0x7fffffff);
    const rand = mulberry32(diceSeed);

    const dice = BOGGLE_DICE.map(faces => [...faces]);
    shuffleInPlace(dice, rand);

    const cellCount = boardSize * boardSize;
    const faces: string[] = [];
    for (let i = 0; i < cellCount; i++) {
        const die = dice[i % dice.length]!;
        faces.push(die[Math.floor(rand() * die.length)]!);
    }

    const grid: string[][] = [];
    for (let r = 0; r < boardSize; r++) {
        grid.push(faces.slice(r * boardSize, r * boardSize + boardSize));
    }

    return { grid, diceSeed };
}
