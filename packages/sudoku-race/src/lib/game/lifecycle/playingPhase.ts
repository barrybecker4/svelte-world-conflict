import type { GameRecord } from '../types';
import { generatePuzzle } from '../puzzle/generator';
import { cloneGrid } from '../grid/grid';
import { filledPercent } from '../completion';
import { slotKey } from '../grid/keys';

export function occupiedSlots(game: GameRecord): number[] {
    return game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
}

export function puzzleSeedFromGame(game: GameRecord, now: number): number {
    const idHash = game.gameId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    return now ^ idHash;
}

export function beginPlayingPhase(game: GameRecord, now: number): void {
    const s = game.sudoku;
    const seed = puzzleSeedFromGame(game, now);
    const { givens, solution } = generatePuzzle(s.settings.gridSize, s.settings.difficulty, seed);

    s.puzzleSeed = seed;
    s.givens = givens;
    s.solution = solution;
    s.phase = 'PLAYING';
    s.startedAt = now;
    s.finishedAtBySlot = {};
    s.progressBySlot = {};
    s.validationBySlot = {};
    s.mistakesBySlot = {};
    s.failedAtBySlot = {};
    for (const slot of occupiedSlots(game)) {
        s.mistakesBySlot[slotKey(slot)] = 0;
    }

    if (s.settings.playMode === 'collaborative') {
        s.sharedBoard = cloneGrid(givens);
        s.enteredBySlot = givens.map(row => row.map(() => -1));
        s.sharedValidation = undefined;
        s.finishedAt = undefined;
    } else {
        s.boardsBySlot = {};
        s.winnerSlotIndex = undefined;
        for (const slot of occupiedSlots(game)) {
            const key = slotKey(slot);
            s.boardsBySlot[key] = cloneGrid(givens);
            s.progressBySlot[key] = {
                filledPercent: 0,
                finished: false
            };
        }
    }
}

export function updateProgressForSlot(game: GameRecord, slot: number): void {
    const s = game.sudoku;
    if (s.settings.playMode !== 'competitive') return;
    const key = slotKey(slot);
    const board = s.boardsBySlot?.[key];
    if (!board) return;
    const finished = !!s.finishedAtBySlot?.[key];
    s.progressBySlot ??= {};
    s.progressBySlot[key] = {
        filledPercent: filledPercent(board, s.givens),
        finished,
        finishedAt: s.finishedAtBySlot?.[key]
    };
}

export function finishGame(game: GameRecord): void {
    game.status = 'COMPLETED';
    game.sudoku.phase = 'RESULTS';
}

export function isPlayingPhase(game: GameRecord): boolean {
    return game.status === 'ACTIVE' && game.sudoku.phase === 'PLAYING';
}

export function assignRanks(game: GameRecord): void {
    const s = game.sudoku;
    if (!s.finishedAtBySlot || !s.progressBySlot) return;
    const entries = Object.entries(s.finishedAtBySlot)
        .map(([k, t]) => ({ slot: k, time: t }))
        .sort((a, b) => a.time - b.time);
    entries.forEach((e, i) => {
        const prog = s.progressBySlot![e.slot];
        if (prog) {
            prog.rank = i + 1;
            prog.finished = true;
            prog.finishedAt = e.time;
        }
    });
}
