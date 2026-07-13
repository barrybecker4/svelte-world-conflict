import { BINGO_BONUS, BOARD_SIZE, letterValue, type Premium } from './constants';
import { getTrieRoot, type TrieNode } from './dictionary';
import { validateAndScorePlacement } from './placement';
import type { BoardCell, PlacementTile, Tile } from './types';

export interface HintPlay {
    word: string;
    score: number;
    placements: PlacementTile[];
}

/**
 * Find top-N legal placements for rack + board (client-side).
 * Uses rack anagrams via the dictionary trie, then validates each candidate placement.
 */
export function findTopPlays(
    board: BoardCell[][],
    premiums: Premium[][],
    rack: Tile[],
    limit = 5,
    timeBudgetMs = 80
): HintPlay[] {
    const start = performance.now();
    const results: HintPlay[] = [];
    const seen = new Set<string>();

    const blankCount = rack.filter(t => t.letter === ' ').length;
    const letters = rack.filter(t => t.letter !== ' ').map(t => t.letter);
    const trie = getTrieRoot();

    const words = new Set<string>();
    collectAnagrams(trie, letters, blankCount, '', words);

    const anchors = findAnchorCells(board);
    const rackIdsByLetter = groupRackIds(rack);

    for (const word of words) {
        if (performance.now() - start > timeBudgetMs) break;
        for (const { row, col, dir } of anchors) {
            if (performance.now() - start > timeBudgetMs) break;
            const placements = tryPlaceWord(board, word, row, col, dir, rackIdsByLetter);
            if (!placements) continue;
            const key = placements.map(p => `${p.tileId}@${p.row},${p.col}:${p.blankAs ?? ''}`).join('|');
            if (seen.has(key)) continue;
            seen.add(key);

            // restore rack grouping for each attempt (clone)
            const rackClone = rack.map(t => ({ ...t }));
            const result = validateAndScorePlacement(board, premiums, rackClone, placements, BINGO_BONUS);
            if (!result.ok) continue;
            results.push({ word: result.words[0]?.word ?? word, score: result.totalScore, placements });
        }
    }

    results.sort((a, b) => b.score - a.score || b.placements.length - a.placements.length);
    return results.slice(0, limit);
}

function groupRackIds(rack: Tile[]): Map<string, string[]> {
    const m = new Map<string, string[]>();
    for (const t of rack) {
        const k = t.letter;
        if (!m.has(k)) m.set(k, []);
        m.get(k)!.push(t.id);
    }
    return m;
}

function collectAnagrams(
    node: TrieNode,
    letters: string[],
    blanks: number,
    prefix: string,
    out: Set<string>
): void {
    if (node.isWord && prefix.length >= 2) out.add(prefix);
    if (prefix.length >= 7 + blanks) return;

    const used = new Set<string>();
    for (let i = 0; i < letters.length; i++) {
        const ch = letters[i];
        if (used.has(ch)) continue;
        used.add(ch);
        const child = node.children.get(ch);
        if (!child) continue;
        const nextLetters = letters.slice(0, i).concat(letters.slice(i + 1));
        collectAnagrams(child, nextLetters, blanks, prefix + ch, out);
    }
    if (blanks > 0) {
        for (const [ch, child] of node.children) {
            collectAnagrams(child, letters, blanks - 1, prefix + ch, out);
        }
    }
}

function findAnchorCells(board: BoardCell[][]): Array<{ row: number; col: number; dir: 'h' | 'v' }> {
    const empty = board.every(row => row.every(c => !c.letter));
    const out: Array<{ row: number; col: number; dir: 'h' | 'v' }> = [];
    if (empty) {
        out.push({ row: 7, col: 7, dir: 'h' }, { row: 7, col: 7, dir: 'v' });
        return out;
    }
    for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
            if (board[r][c].letter) continue;
            const touch =
                (r > 0 && board[r - 1][c].letter) ||
                (r < BOARD_SIZE - 1 && board[r + 1][c].letter) ||
                (c > 0 && board[r][c - 1].letter) ||
                (c < BOARD_SIZE - 1 && board[r][c + 1].letter);
            if (touch) {
                out.push({ row: r, col: c, dir: 'h' }, { row: r, col: c, dir: 'v' });
            }
        }
    }
    return out;
}

function tryPlaceWord(
    board: BoardCell[][],
    word: string,
    startRow: number,
    startCol: number,
    dir: 'h' | 'v',
    rackIdsByLetter: Map<string, string[]>
): PlacementTile[] | null {
    const ids = new Map(Array.from(rackIdsByLetter.entries()).map(([k, v]) => [k, [...v]]));
    const placements: PlacementTile[] = [];
    let r = startRow;
    let c = startCol;

    // Align so first letter can start at various offsets — try placing word so it includes the anchor
    for (let offset = 0; offset < word.length; offset++) {
        const attempt = tryFrom(
            board,
            word,
            dir === 'h' ? startRow : startRow - offset,
            dir === 'h' ? startCol - offset : startCol,
            dir,
            new Map(Array.from(ids.entries()).map(([k, v]) => [k, [...v]]))
        );
        if (attempt) return attempt;
    }
    return null;

    function tryFrom(
        board: BoardCell[][],
        word: string,
        sr: number,
        sc: number,
        dir: 'h' | 'v',
        pool: Map<string, string[]>
    ): PlacementTile[] | null {
        const placements: PlacementTile[] = [];
        let usesAnchor = false;
        for (let i = 0; i < word.length; i++) {
            const rr = dir === 'h' ? sr : sr + i;
            const cc = dir === 'h' ? sc + i : sc;
            if (rr < 0 || rr >= BOARD_SIZE || cc < 0 || cc >= BOARD_SIZE) return null;
            const existing = board[rr][cc].letter;
            const ch = word[i];
            if (existing) {
                if (existing !== ch) return null;
                if (rr === startRow && cc === startCol) usesAnchor = true;
                continue;
            }
            if (rr === startRow && cc === startCol) usesAnchor = true;
            let tileId = pool.get(ch)?.pop();
            let blankAs: string | undefined;
            if (!tileId) {
                tileId = pool.get(' ')?.pop();
                if (!tileId) return null;
                blankAs = ch;
            }
            placements.push({ row: rr, col: cc, tileId, blankAs });
        }
        if (placements.length === 0) return null;
        if (!usesAnchor && board.some(row => row.some(c => c.letter))) {
            // must touch the designated anchor when board non-empty — already checked via offset search
        }
        return placements;
    }
}

export function scoreLetterPreview(letter: string, isBlank: boolean): number {
    return letterValue(letter, isBlank);
}
