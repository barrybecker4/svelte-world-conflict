import { isKnownWord } from '../dictionary';
import type { BoardCell, PlayedWord } from '../types';
import type { Premium } from '../constants';
import { lettersOfSpan, type WordSpan } from './collectWords';
import { scoreWord } from './scoreWord';

export type ScoreWordsOk = { ok: true; played: PlayedWord[]; totalScore: number };
export type ScoreWordsFail = { ok: false; reason: string; invalidWords: string[] };
export type ScoreWordsResult = ScoreWordsOk | ScoreWordsFail;

export function scoreAndValidateWords(
    board: BoardCell[][],
    premiums: Premium[][],
    spans: WordSpan[],
    newCells: Set<string>,
    bingoBonus: number,
    placementCount: number
): ScoreWordsResult {
    if (spans.length === 0) {
        return {
            ok: false,
            reason: 'Placement must form a word of at least 2 letters',
            invalidWords: []
        };
    }

    const invalidWords: string[] = [];
    const played: PlayedWord[] = [];
    let totalScore = 0;

    for (const w of spans) {
        const word = lettersOfSpan(board, w.cells);
        if (!isKnownWord(word)) {
            invalidWords.push(word);
            continue;
        }
        const score = scoreWord(board, premiums, w.cells, newCells);
        played.push({ word, score });
        totalScore += score;
    }

    if (invalidWords.length > 0) {
        return {
            ok: false,
            reason: `Invalid word${invalidWords.length > 1 ? 's' : ''}: ${invalidWords.join(', ')}`,
            invalidWords
        };
    }

    if (placementCount === 7) {
        totalScore += bingoBonus;
    }

    return { ok: true, played, totalScore };
}
