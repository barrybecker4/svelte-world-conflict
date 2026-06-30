import type { BoggleGameState, GameRecord, WordsWire } from './types';

function maskWords(
    wordsBySlot: Record<string, string[]>,
    forSlot: number | null
): Record<string, WordsWire> {
    const out: Record<string, WordsWire> = {};
    for (const [k, words] of Object.entries(wordsBySlot)) {
        if (forSlot !== null && k === String(forSlot)) {
            out[k] = words;
        } else {
            out[k] = { wordCount: words.length };
        }
    }
    return out;
}

export function redactGameForApi(game: GameRecord, forSlot: number | null): GameRecord {
    const b = game.boggle;
    if (game.status === 'PENDING') {
        return game;
    }

    if (b.phase === 'PLAYING') {
        return {
            ...game,
            boggle: {
                ...b,
                wordsBySlot: maskWords(b.wordsBySlot, forSlot) as unknown as Record<string, string[]>
            }
        };
    }

    return game;
}

export function getWordCountForSlot(game: GameRecord, slot: number): number {
    const entry = game.boggle.wordsBySlot[String(slot)];
    if (!entry) return 0;
    if (Array.isArray(entry)) return entry.length;
    if (typeof entry === 'object' && entry !== null && 'wordCount' in entry) {
        return (entry as { wordCount: number }).wordCount;
    }
    return 0;
}

export function getWordsForSlot(game: GameRecord, slot: number): string[] {
    const entry = game.boggle.wordsBySlot[String(slot)];
    if (Array.isArray(entry)) return entry;
    return [];
}

export function isWordsWire(entry: unknown): entry is { wordCount: number } {
    return !!entry && typeof entry === 'object' && 'wordCount' in entry && !Array.isArray(entry);
}

import type { BoardSize } from './constants';

export function createInitialBoggleState(roundDurationMs: number, boardSize: BoardSize = 4): BoggleGameState {
    return {
        boardSize,
        roundDurationMs,
        phase: 'PLAYING',
        phaseStartedAt: 0,
        phaseEndsAt: 0,
        grid: [],
        diceSeed: 0,
        wordsBySlot: {},
        scores: {},
        breakdown: null,
        allPuzzleWords: null
    };
}
