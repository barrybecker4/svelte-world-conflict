import type { GameRecord } from '#lib/server/storage/types.js';
import type { SnakeAction } from '#lib/game/actions/types.js';

export type ResignValidation =
    | { ok: true; action: SnakeAction }
    | { ok: false; status: number; error: string };

export function validateResign(record: GameRecord, slotIndex: number): ResignValidation {
    if (!record.gameState) {
        return { ok: false, status: 400, error: 'Game not active' };
    }

    const phase = record.gameState.phase;
    if (phase !== 'playing' && phase !== 'countdown') {
        return { ok: false, status: 400, error: 'Game not active' };
    }

    const snake = record.gameState.snakes[slotIndex];
    if (!snake) {
        return { ok: false, status: 400, error: 'Player not found' };
    }
    if (!snake.alive) {
        return { ok: false, status: 400, error: 'Snake already dead' };
    }

    return { ok: true, action: { type: 'resign', slotIndex } };
}
