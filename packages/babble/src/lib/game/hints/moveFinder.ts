import { BINGO_BONUS, type Premium } from '../constants';
import { getTrieRoot } from '../dictionary';
import { validateAndScorePlacement } from '../board/placement';
import type { BoardCell, Tile } from '../types';
import { collectAnagrams, groupRackIds } from './anagrams';
import { findAnchorCells } from './anchors';
import { tryPlaceWord } from './tryPlace';
import type { HintPlay } from './types';

export type { HintPlay } from './types';

/**
 * Find top-N legal placements for rack + board (client-side).
 * Heuristic: rack anagrams via the dictionary trie, then validate each candidate.
 * Not a complete move generator (board letters are only used when aligning through anchors).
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

            const rackClone = rack.map(t => ({ ...t }));
            const result = validateAndScorePlacement(board, premiums, rackClone, placements, BINGO_BONUS);
            if (!result.ok) continue;
            results.push({
                word: result.words[0]?.word ?? word,
                score: result.totalScore,
                placements
            });
        }
    }

    results.sort((a, b) => b.score - a.score || b.placements.length - a.placements.length);
    return results.slice(0, limit);
}

/** True if the rack has at least one legal placement on this board (hint-heuristic). */
export function hasLegalPlay(
    board: BoardCell[][],
    premiums: Premium[][],
    rack: Tile[],
    timeBudgetMs = 500
): boolean {
    if (rack.length === 0) return false;
    return findTopPlays(board, premiums, rack, 1, timeBudgetMs).length > 0;
}
