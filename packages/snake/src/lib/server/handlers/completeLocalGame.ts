import {
    applyLocalTickRoomCompletion,
    completeLocalTickRoomGame,
    validateCompleteLocalTickRoomBody,
    type CompleteLocalTickRoomResult
} from 'multiplayer-framework/server';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';

export type CompleteLocalGameResult = CompleteLocalTickRoomResult;

export function validateCompleteLocalBody(
    gameState: SnakeState | undefined
): { ok: true; gameState: SnakeState } | { ok: false; error: string } {
    return validateCompleteLocalTickRoomBody(gameState);
}

/** Mutates `game` when transitioning ACTIVE local → COMPLETED. */
export function applyLocalGameCompletion(
    game: GameRecord,
    gameState: SnakeState
): CompleteLocalGameResult {
    return applyLocalTickRoomCompletion(game, gameState);
}

export async function completeLocalGame(
    gameId: string,
    gameState: SnakeState | undefined,
    gameStorage: GameStorage
): Promise<CompleteLocalGameResult> {
    return completeLocalTickRoomGame(gameId, gameState, gameStorage);
}
