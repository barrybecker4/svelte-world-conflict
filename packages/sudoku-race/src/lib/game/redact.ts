import type { GameRecord, RedactedGameRecord } from './types';

function stripSolution<T extends GameRecord>(game: T): T {
    const { solution, ...rest } = game.sudoku;
    return {
        ...game,
        sudoku: rest as GameRecord['sudoku']
    };
}

export function redactGameForApi(game: GameRecord, forSlot: number | null): RedactedGameRecord {
    if (game.status === 'PENDING') {
        return stripSolution(game) as RedactedGameRecord;
    }

    const s = game.sudoku;
    const isResults = s.phase === 'RESULTS' || game.status === 'COMPLETED';

    if (isResults) {
        return {
            ...game,
            sudoku: {
                ...s,
                solution: s.solution
            }
        } as RedactedGameRecord;
    }

    if (s.settings.playMode === 'collaborative') {
        return {
            ...game,
            sudoku: {
                ...s,
                solution: undefined,
                sharedBoard: s.sharedBoard,
                sharedValidation: s.sharedValidation ?? null,
                myBoard: s.sharedBoard,
                myValidation: s.sharedValidation ?? null
            }
        } as RedactedGameRecord;
    }

    const myKey = forSlot !== null ? String(forSlot) : null;
    const progressBySlot = s.progressBySlot ?? {};

    const boardsBySlot: Record<string, null> = {};
    for (const key of Object.keys(progressBySlot)) {
        boardsBySlot[key] = null;
    }

    const redacted: RedactedGameRecord = {
        ...game,
        sudoku: {
            ...s,
            solution: undefined,
            boardsBySlot: boardsBySlot as Record<string, number[][] | null>,
            validationBySlot: {},
            progressBySlot,
            myBoard: myKey ? s.boardsBySlot?.[myKey] : undefined,
            myValidation: myKey ? s.validationBySlot?.[myKey] : undefined
        }
    };

    if (myKey && s.boardsBySlot?.[myKey]) {
        redacted.sudoku.myBoard = s.boardsBySlot[myKey];
    }
    if (myKey && s.validationBySlot?.[myKey]) {
        redacted.sudoku.myValidation = s.validationBySlot[myKey];
    }

    return redacted;
}

export function createInitialSudokuState(settings: GameRecord['sudoku']['settings']) {
    return {
        settings,
        phase: 'PLAYING' as const,
        startedAt: 0,
        puzzleSeed: 0,
        givens: [] as number[][]
    };
}
