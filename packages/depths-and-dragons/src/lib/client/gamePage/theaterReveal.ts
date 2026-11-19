import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';
import { appendTheaterBatch } from '@dnd/game-core/dice/theaterRolls';
import { latestBatch, mergeRollBatch, REVEAL_STAGGER_MS, syncBatchesFromGame } from '#lib/client/dice/theaterState.js';
import { playTheaterRollSound } from '#lib/client/audio/playTheaterRollSound.js';

export type TheaterRevealCallbacks = {
    getPlayerSlot: () => number;
    getBatches: () => TheaterRollBatch[];
    setBatches: (batches: TheaterRollBatch[]) => void;
    getRevealCount: () => number;
    setRevealCount: (count: number) => void;
    getAnimating: () => boolean;
    setAnimating: (animating: boolean) => void;
    setCollapsed: (collapsed: boolean) => void;
    getGame: () => GameRecord | null;
    setGame: (game: GameRecord) => void;
};

export function createTheaterRevealController(callbacks: TheaterRevealCallbacks) {
    let revealTimer: ReturnType<typeof setInterval> | null = null;

    function stopReveal(): void {
        if (revealTimer !== null) {
            clearInterval(revealTimer);
            revealTimer = null;
        }
        callbacks.setAnimating(false);
    }

    function playRollSound(index: number, batch: TheaterRollBatch): void {
        const entry = batch.entries[index];
        if (entry) void playTheaterRollSound(entry);
    }

    function startReveal(batch: TheaterRollBatch): void {
        stopReveal();
        const total = batch.entries.length;
        if (total === 0) return;
        callbacks.setAnimating(true);
        callbacks.setRevealCount(1);
        playRollSound(0, batch);
        let count = 1;
        revealTimer = setInterval(() => {
            count += 1;
            callbacks.setRevealCount(count);
            playRollSound(count - 1, batch);
            if (count >= total) stopReveal();
        }, REVEAL_STAGGER_MS);
    }

    function syncFromGame(g: GameRecord): void {
        const batches = syncBatchesFromGame(callbacks.getBatches(), g, callbacks.getPlayerSlot());
        callbacks.setBatches(batches);
        if (!callbacks.getAnimating()) {
            const latest = latestBatch(batches);
            callbacks.setRevealCount(latest?.entries.length ?? 0);
        }
    }

    function handleRollsResolved(batch: TheaterRollBatch): void {
        callbacks.setBatches(mergeRollBatch(callbacks.getBatches(), batch));
        const game = callbacks.getGame();
        if (game) {
            callbacks.setGame({
                ...game,
                dnd: {
                    ...game.dnd,
                    rollTheater: appendTheaterBatch(game.dnd.rollTheater, batch)
                }
            });
        }
        callbacks.setCollapsed(false);
        startReveal(batch);
    }

    function dispose(): void {
        stopReveal();
    }

    return { stopReveal, startReveal, syncFromGame, handleRollsResolved, dispose };
}
