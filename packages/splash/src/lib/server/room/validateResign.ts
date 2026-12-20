import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashAction } from '#lib/game/actions/types.js';

export type ResignValidation =
    | { ok: true; action: SplashAction }
    | { ok: false; status: number; error: string };

export function validateResign(record: GameRecord, slotIndex: number): ResignValidation {
    if (!record.gameState || record.gameState.phase !== 'playing') {
        return { ok: false, status: 400, error: 'Game not active' };
    }
    const player = record.gameState.players.find(p => p.slotIndex === slotIndex);
    if (!player) {
        return { ok: false, status: 400, error: 'Player not found' };
    }
    const seat = record.gameState.seats.find(s => s.slotIndex === slotIndex);
    if (!seat) {
        return { ok: false, status: 400, error: 'Player not found' };
    }
    if (seat.active === false) {
        return { ok: false, status: 400, error: 'Player already eliminated' };
    }
    return { ok: true, action: { type: 'resign', slotIndex } };
}
