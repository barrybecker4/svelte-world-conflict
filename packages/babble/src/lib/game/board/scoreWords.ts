import { isKnownWord } from '../dictionary';
import type { BoardCell, PlayedWord, PlayScoreReveal, WordScoreBreakdown } from '../types';
import type { Premium } from '../constants';
import { lettersOfSpan, type WordSpan } from './collectWords';
import { analyzeWordScore } from './scoreWord';

export type ScoreWordsOk = {
    ok: true;
    played: PlayedWord[];
    totalScore: number;
    scoreReveal: PlayScoreReveal;
};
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
    const breakdowns: WordScoreBreakdown[] = [];
    let totalScore = 0;

    for (const w of spans) {
        const word = lettersOfSpan(board, w.cells);
        if (!isKnownWord(word)) {
            invalidWords.push(word);
            continue;
        }
        const breakdown = analyzeWordScore(board, premiums, w.cells, newCells, word);
        breakdowns.push(breakdown);
        played.push({ word, score: breakdown.score });
        totalScore += breakdown.score;
    }

    if (invalidWords.length > 0) {
        return {
            ok: false,
            reason: `Invalid word${invalidWords.length > 1 ? 's' : ''}: ${invalidWords.join(', ')}`,
            invalidWords
        };
    }

    const bingo = placementCount === 7;
    if (bingo) {
        totalScore += bingoBonus;
    }

    const newCellList = [...newCells].map(key => {
        const [r, c] = key.split(',').map(Number);
        return { r, c };
    });

    return {
        ok: true,
        played,
        totalScore,
        scoreReveal: {
            words: breakdowns,
            newCells: newCellList,
            bingo,
            totalScore
        }
    };
}
