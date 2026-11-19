import type { GameRecord } from '#lib/game/types.js';
import { pickAiGuess } from '#lib/game/ai/pickGuess.js';
import { GameApiClient } from '#lib/GameApiClient.js';

/**
 * Client-side AI for seats this browser is responsible for hosting
 * (creator drives AI guessers + AI master is already handled server-side on start/guess).
 */
export function scheduleAiGuesses(
    game: GameRecord,
    gameId: string,
    hostSlot: number | null,
    timers: Map<number, ReturnType<typeof setTimeout>>
): void {
    if (game.status !== 'ACTIVE' || !game.codeCracker.secretLocked) {
        clearAiTimers(timers);
        return;
    }
    if (hostSlot === null) return;
    // Only the host client drives AI guessers to avoid duplicate submits
    if (hostSlot !== game.hostSlotIndex) return;

    const delayMs = game.codeCracker.options.aiThinkDelaySeconds * 1000;
    const api = new GameApiClient(gameId);
    const { positions, numColors, scoringMode } = game.codeCracker.options;

    for (const player of game.players) {
        if (!player.isAI || player.role !== 'guesser') continue;
        const board = game.codeCracker.boards.find(b => b.slotIndex === player.slotIndex);
        if (!board) continue;
        if (board.status !== 'active' || board.pending) continue;
        if (timers.has(player.slotIndex)) continue;

        const difficulty = player.aiDifficulty ?? 'medium';
        const t = setTimeout(() => {
            timers.delete(player.slotIndex);
            try {
                const pegs = pickAiGuess(board, positions, numColors, scoringMode, difficulty);
                void api.guess(player.slotIndex, pegs);
            } catch {
                /* ignore */
            }
        }, delayMs);
        timers.set(player.slotIndex, t);
    }
}

export function clearAiTimers(timers: Map<number, ReturnType<typeof setTimeout>>): void {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
}
