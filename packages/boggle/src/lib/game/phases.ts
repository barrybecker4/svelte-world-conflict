import type { GameRecord } from './types';
import { shakeBoard } from './dice';
import { findAllWordsOnGrid } from './puzzleSolver';
import { scoreRound } from './scoring';
import { resolveBoardSize, RESULTS_DWELL_MS } from './constants';
import { createInitialBoggleState } from './redact';

function slotKey(slot: number): string {
    return String(slot);
}

export function occupiedSlots(game: GameRecord): number[] {
    return game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
}

export function initScoresForPlayers(game: GameRecord): void {
    for (const slot of occupiedSlots(game)) {
        game.boggle.scores[slotKey(slot)] = 0;
    }
}

export function beginPlayingPhase(game: GameRecord, now: number): void {
    const b = game.boggle;
    const { grid, diceSeed } = shakeBoard(now, resolveBoardSize(game.boggle.boardSize));
    b.grid = grid;
    b.diceSeed = diceSeed;
    b.phase = 'PLAYING';
    b.phaseStartedAt = now;
    b.phaseEndsAt = now + b.roundDurationMs;
    b.wordsBySlot = {};
    b.breakdown = null;
    b.allPuzzleWords = null;
    initScoresForPlayers(game);
}

export function enterResultsPhase(game: GameRecord, now: number): void {
    const b = game.boggle;
    const breakdown = scoreRound(b.grid, b.wordsBySlot, occupiedSlots(game));
    b.breakdown = breakdown;
    b.allPuzzleWords = findAllWordsOnGrid(b.grid);
    for (const slot of occupiedSlots(game)) {
        const key = slotKey(slot);
        b.scores[key] = breakdown.bySlot[key]?.roundPoints ?? 0;
    }
    b.phase = 'RESULTS';
    b.phaseStartedAt = now;
    b.phaseEndsAt = now + RESULTS_DWELL_MS;
}

export function finishGame(game: GameRecord): void {
    game.status = 'COMPLETED';
    game.boggle.phase = 'RESULTS';
}

export function advanceBogglePhases(game: GameRecord, now: number): boolean {
    if (game.status !== 'ACTIVE') return false;
    const b = game.boggle;
    let changed = false;

    if (b.phase === 'PLAYING' && now >= b.phaseEndsAt) {
        enterResultsPhase(game, now);
        changed = true;
    }

    // Score reveal is the end of the round. Rematch is offered on the results
    // screen, and shared rematch requires COMPLETED (not a 30s RESULTS dwell).
    if (b.phase === 'RESULTS') {
        finishGame(game);
        changed = true;
    }

    return changed;
}

export function isPlayingPhase(game: GameRecord): boolean {
    return game.status === 'ACTIVE' && game.boggle.phase === 'PLAYING';
}

export { createInitialBoggleState };
