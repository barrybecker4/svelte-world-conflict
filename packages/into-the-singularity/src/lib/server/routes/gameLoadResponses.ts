import { json } from '@sveltejs/kit';
import type { GameRecord, GameState } from '#lib/game/types.js';

export type GameRecordWithState = GameRecord & { gameState: GameState };

export type RequireGameRecordWithStateResult =
    | { ok: true; game: GameRecordWithState }
    | { ok: false; response: Response };

export function requireGameRecordWithState(game: GameRecord | null): RequireGameRecordWithStateResult {
    if (!game) {
        return { ok: false, response: json({ error: 'Game not found' }, { status: 404 }) };
    }
    if (!game.gameState) {
        return { ok: false, response: json({ error: 'Game state not initialized' }, { status: 500 }) };
    }
    return { ok: true, game: game as GameRecordWithState };
}
