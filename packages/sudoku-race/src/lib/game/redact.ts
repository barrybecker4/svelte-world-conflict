import { collaborativeContributions, contributionBySlotRecord } from './completion';
import type { ContributionWire, GameRecord, RedactedGameRecord } from './types';
import type { CellValidationState } from './validation';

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

function cloneGrid<T>(grid: T[][]): T[][] {
    return grid.map(row => [...row]);
}

function buildContributionBySlot(game: GameRecord): Record<string, ContributionWire> {
    const s = game.sudoku;
    if (!s.sharedBoard || !s.solution || !s.enteredBySlot) return {};
    return contributionBySlotRecord(
        collaborativeContributions(s.sharedBoard, s.givens, s.solution, s.enteredBySlot)
    );
}

/**
 * Hide wrong cells from everyone except the placer (collaborative + validation on).
 * When forSlot is null (broadcast wire), all wrongs are emptied.
 */
function privatizeCollaborativeWrongs(
    board: number[][],
    validation: CellValidationState[][],
    enteredBySlot: number[][],
    forSlot: number | null
): {
    board: number[][];
    validation: CellValidationState[][];
    enteredBySlot: number[][];
} {
    const nextBoard = cloneGrid(board);
    const nextValidation = cloneGrid(validation);
    const nextEntered = cloneGrid(enteredBySlot);
    const len = nextBoard.length;

    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            if (nextValidation[r]![c] !== 'wrong') continue;
            if (nextEntered[r]![c] === forSlot) continue;
            nextBoard[r]![c] = 0;
            nextValidation[r]![c] = 'empty';
            nextEntered[r]![c] = -1;
        }
    }

    return { board: nextBoard, validation: nextValidation, enteredBySlot: nextEntered };
}

function redactCollaborative(game: GameRecord, forSlot: number | null): RedactedGameRecord {
    const s = game.sudoku;
    const contributionBySlot = buildContributionBySlot(game);

    let sharedBoard = s.sharedBoard;
    let sharedValidation: CellValidationState[][] | null = s.sharedValidation ?? null;
    let enteredBySlot = s.enteredBySlot;

    if (
        s.settings.allowValidation &&
        sharedBoard &&
        sharedValidation &&
        enteredBySlot
    ) {
        const privatized = privatizeCollaborativeWrongs(
            sharedBoard,
            sharedValidation,
            enteredBySlot,
            forSlot
        );
        sharedBoard = privatized.board;
        sharedValidation = privatized.validation;
        enteredBySlot = privatized.enteredBySlot;
    }

    return {
        ...game,
        sudoku: {
            ...s,
            solution: undefined,
            sharedBoard,
            sharedValidation,
            enteredBySlot,
            contributionBySlot,
            myBoard: sharedBoard,
            myValidation: sharedValidation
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
        return redactCollaborative(game, forSlot);
    }

    return redactCompetitive(game, forSlot);
}
