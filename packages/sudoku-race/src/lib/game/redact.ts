import type { GameRecord, RedactedGameRecord } from './types';

function stripSolution<T extends GameRecord>(game: T): T {
    const { solution, ...rest } = game.sudoku;
    return {
        ...game,
        sudoku: rest as GameRecord['sudoku']
    };
}

function isResultsPhase(game: GameRecord): boolean {
    return game.sudoku.phase === 'RESULTS' || game.status === 'COMPLETED';
}

function redactCollaborative(game: GameRecord): RedactedGameRecord {
    const s = game.sudoku;
    return {
        ...game,
        sudoku: {
            ...s,
            solution: undefined,
            sharedBoard: s.sharedBoard,
            sharedValidation: s.sharedValidation ?? null,
            enteredBySlot: s.enteredBySlot,
            myBoard: s.sharedBoard,
            myValidation: s.sharedValidation ?? null
        }
    } as RedactedGameRecord;
}

function redactCompetitive(game: GameRecord, forSlot: number | null): RedactedGameRecord {
    const s = game.sudoku;
    const myKey = forSlot !== null ? String(forSlot) : null;
    const progressBySlot = s.progressBySlot ?? {};

    const boardsBySlot: Record<string, null> = {};
    for (const key of Object.keys(progressBySlot)) {
        boardsBySlot[key] = null;
    }

    return {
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
    } as RedactedGameRecord;
}

export function redactGameForApi(game: GameRecord, forSlot: number | null): RedactedGameRecord {
    if (game.status === 'PENDING') {
        return stripSolution(game) as RedactedGameRecord;
    }

    if (isResultsPhase(game)) {
        return {
            ...game,
            sudoku: {
                ...game.sudoku,
                solution: game.sudoku.solution
            }
        } as RedactedGameRecord;
    }

    if (game.sudoku.settings.playMode === 'collaborative') {
        return redactCollaborative(game);
    }

    return redactCompetitive(game, forSlot);
}
