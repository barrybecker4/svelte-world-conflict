import type { GameRecord, Player, SudokuSettings } from './types';
import { createInitialSudokuState } from './phases';
import { generatePuzzle, createPlayerBoardFromGivens } from './generator';
import { filledPercent } from './completion';
import type { PlayMode } from './constants';

export function emptyPlayer(slotIndex: number, color: string): Player {
    return {
        slotIndex,
        name: '',
        color,
        isAI: false
    };
}

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    maxPlayers: number,
    playerColors: string[],
    settings: SudokuSettings
): GameRecord {
    const now = Date.now();
    const players: Player[] = [];
    for (let i = 0; i < maxPlayers; i++) {
        const color = playerColors[i % playerColors.length] ?? playerColors[0]!;
        if (i === 0) {
            players.push({
                slotIndex: 0,
                name: hostName.trim(),
                color,
                isAI: false
            });
        } else {
            players.push(emptyPlayer(i, color));
        }
    }

    return {
        gameId,
        status: 'PENDING',
        hostSlotIndex: 0,
        maxPlayers,
        players,
        sudoku: createInitialSudokuState(settings),
        createdAt: now,
        lastUpdateAt: now,
        activity: []
    };
}

function slotKey(slot: number): string {
    return String(slot);
}

export function occupiedSlots(game: GameRecord): number[] {
    return game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
}

export function beginPlayingPhase(game: GameRecord, now: number): void {
    const s = game.sudoku;
    const seed = now ^ game.gameId.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const { givens, solution } = generatePuzzle(s.settings.gridSize, s.settings.difficulty, seed);

    s.puzzleSeed = seed;
    s.givens = givens;
    s.solution = solution;
    s.phase = 'PLAYING';
    s.startedAt = now;
    s.finishedAtBySlot = {};
    s.progressBySlot = {};
    s.validationBySlot = {};

    if (s.settings.playMode === 'collaborative') {
        s.sharedBoard = createPlayerBoardFromGivens(givens);
        s.sharedValidation = undefined;
        s.finishedAt = undefined;
    } else {
        s.boardsBySlot = {};
        s.winnerSlotIndex = undefined;
        for (const slot of occupiedSlots(game)) {
            const key = slotKey(slot);
            s.boardsBySlot[key] = createPlayerBoardFromGivens(givens);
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

export function refreshAllProgress(game: GameRecord): void {
    for (const slot of occupiedSlots(game)) {
        updateProgressForSlot(game, slot);
    }
}

export function finishGame(game: GameRecord): void {
    game.status = 'COMPLETED';
    game.sudoku.phase = 'RESULTS';
}

export function isPlayingPhase(game: GameRecord): boolean {
    return game.status === 'ACTIVE' && game.sudoku.phase === 'PLAYING';
}

export function isCompetitive(game: GameRecord): boolean {
    return game.sudoku.settings.playMode === 'competitive';
}

export function isCollaborative(game: GameRecord): boolean {
    return game.sudoku.settings.playMode === 'collaborative';
}

export function getBoardForSlot(game: GameRecord, slot: number): number[][] | null {
    const s = game.sudoku;
    if (s.settings.playMode === 'collaborative') {
        return s.sharedBoard ?? null;
    }
    return s.boardsBySlot?.[slotKey(slot)] ?? null;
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
