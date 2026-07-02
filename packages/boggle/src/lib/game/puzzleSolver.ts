import { MIN_WORD_LENGTH } from './constants';
import { getTrieRoot, type TrieNode } from './dictionary';
import { BOGGLE_DIRS, cellLetters, getGridSize } from './gridTiles';
import { wordPoints } from './scoring';
import type { PuzzleWord } from './types';

const MAX_WORD_LENGTH = 14;

function createVisitedGrid(gridSize: number): boolean[][] {
    return Array.from({ length: gridSize }, () => Array(gridSize).fill(false));
}

function advanceThroughTrieForCell(
    cell: string,
    trieNode: TrieNode
): { nextNode: TrieNode; letters: string } | null {
    const letters = cellLetters(cell);
    let currentNode = trieNode;
    for (const letter of letters) {
        const next = currentNode.children.get(letter);
        if (!next) return null;
        currentNode = next;
    }
    return { nextNode: currentNode, letters };
}

function isValidNeighbor(row: number, col: number, gridSize: number, visited: boolean[][]): boolean {
    return row >= 0 && row < gridSize && col >= 0 && col < gridSize && !visited[row]![col];
}

function toPuzzleWord(word: string): PuzzleWord {
    return { word, length: word.length, points: wordPoints(word.length) };
}

function sortFoundWords(words: string[]): string[] {
    return words.sort((a, b) => b.length - a.length || a.localeCompare(b));
}

function searchFromCell(
    row: number,
    col: number,
    trieNode: TrieNode,
    wordSoFar: string,
    visited: boolean[][],
    grid: string[][],
    gridSize: number,
    foundWords: Set<string>
): void {
    if (wordSoFar.length > MAX_WORD_LENGTH) return;

    const result = advanceThroughTrieForCell(grid[row]![col]!, trieNode);
    if (!result) return;

    const { nextNode, letters } = result;
    const currentWord = wordSoFar + letters;

    if (nextNode.isWord && currentWord.length >= MIN_WORD_LENGTH) {
        foundWords.add(currentWord);
    }

    visited[row]![col] = true;
    for (const [rowDelta, colDelta] of BOGGLE_DIRS) {
        const neighborRow = row + rowDelta;
        const neighborCol = col + colDelta;
        if (!isValidNeighbor(neighborRow, neighborCol, gridSize, visited)) continue;
        searchFromCell(neighborRow, neighborCol, nextNode, currentWord, visited, grid, gridSize, foundWords);
    }
    visited[row]![col] = false;
}

export function findAllWordsOnGrid(grid: string[][]): PuzzleWord[] {
    const trieRoot = getTrieRoot();
    const foundWords = new Set<string>();
    const gridSize = getGridSize(grid);

    for (let row = 0; row < gridSize; row++) {
        for (let col = 0; col < gridSize; col++) {
            searchFromCell(row, col, trieRoot, '', createVisitedGrid(gridSize), grid, gridSize, foundWords);
        }
    }

    return sortFoundWords([...foundWords]).map(toPuzzleWord);
}
