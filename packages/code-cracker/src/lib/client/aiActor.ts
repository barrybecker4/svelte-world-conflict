import type { GameRecord } from '#lib/game/types.js';
import { pickAiGuess } from '#lib/game/ai/pickGuess.js';
import { aiMayGuessNow } from '#lib/game/ai/pacing.js';
import { GameApiClient } from '#lib/client/GameApiClient.js';

function scheduleOneAiGuess(
    game: GameRecord,
    player: GameRecord['players'][number],
    api: GameApiClient,
    delayMs: number,
    timers: Map<number, ReturnType<typeof setTimeout>>
): void {
    if (!player.isAI || player.role !== 'guesser') return;
    const board = game.codeCracker.boards.find(b => b.slotIndex === player.slotIndex);
    if (!board) return;
    if (board.status !== 'active' || board.pending) return;
    if (timers.has(player.slotIndex)) return;
    // Re-evaluated on every game update, so a held Easy AI resumes when a human submits.
    if (!aiMayGuessNow(game, player.slotIndex)) return;

    const { positions, numColors, scoringMode } = game.codeCracker.options;
    const difficulty = player.aiDifficulty ?? 'medium';
    const t = setTimeout(() => {
        timers.delete(player.slotIndex);
        const pegs = pickAiGuess(board, positions, numColors, scoringMode, difficulty);
        void api.guess(player.slotIndex, pegs).catch(err => {
            console.error('[code-cracker] AI guess submit failed', err);
            throw err;
        });
    }, delayMs);
    timers.set(player.slotIndex, t);
}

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

    for (const player of game.players) {
        scheduleOneAiGuess(game, player, api, delayMs, timers);
    }
}

export function clearAiTimers(timers: Map<number, ReturnType<typeof setTimeout>>): void {
    for (const t of timers.values()) clearTimeout(t);
    timers.clear();
}
