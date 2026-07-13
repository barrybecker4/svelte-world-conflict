import { LETTER_COUNTS, RACK_SIZE } from './constants';
import type { BoardCell, Tile } from './types';
import { PREMIUM_GRID, BOARD_SIZE } from './constants';

let tileSeq = 0;

export function resetTileSeqForTests(): void {
    tileSeq = 0;
}

export function createTile(letter: string): Tile {
    tileSeq += 1;
    return { id: `t${tileSeq}`, letter: letter.toUpperCase() };
}

export function createFullBag(): Tile[] {
    const tiles: Tile[] = [];
    for (const [letter, count] of Object.entries(LETTER_COUNTS)) {
        for (let i = 0; i < count; i++) {
            tiles.push(createTile(letter));
        }
    }
    return shuffle(tiles);
}

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

export function createEmptyBoard(): BoardCell[][] {
    return Array.from({ length: BOARD_SIZE }, () =>
        Array.from({ length: BOARD_SIZE }, () => ({
            letter: null,
            isBlank: false,
            tileId: null
        }))
    );
}

export function cloneBoard(board: BoardCell[][]): BoardCell[][] {
    return board.map(row => row.map(c => ({ ...c })));
}

export function drawTiles(bag: Tile[], n: number): { drawn: Tile[]; bag: Tile[] } {
    const drawn = bag.slice(0, n);
    return { drawn, bag: bag.slice(n) };
}

export function fillRack(rack: Tile[], bag: Tile[]): { rack: Tile[]; bag: Tile[] } {
    const need = RACK_SIZE - rack.length;
    if (need <= 0) return { rack, bag };
    const { drawn, bag: nextBag } = drawTiles(bag, need);
    return { rack: [...rack, ...drawn], bag: nextBag };
}

export function dealOpeningRacks(
    playerSlots: number[],
    bag: Tile[]
): { racks: Record<string, Tile[]>; bag: Tile[] } {
    let remaining = bag;
    const racks: Record<string, Tile[]> = {};
    for (const slot of playerSlots) {
        const { drawn, bag: next } = drawTiles(remaining, RACK_SIZE);
        racks[String(slot)] = drawn;
        remaining = next;
    }
    return { racks, bag: remaining };
}

export function isBoardEmpty(board: BoardCell[][]): boolean {
    for (const row of board) {
        for (const cell of row) {
            if (cell.letter) return false;
        }
    }
    return true;
}

export function premiumGrid() {
    return PREMIUM_GRID.map(row => [...row]);
}
