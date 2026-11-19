import {
    applyLocalTickRoomCompletion,
    completeLocalTickRoomGame,
    validateCompleteLocalTickRoomBody,
    type CompleteLocalTickRoomResult
} from 'multiplayer-framework/server';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';

export type CompleteLocalGameResult = CompleteLocalTickRoomResult;

export function validateCompleteLocalBody(
    gameState: SplashState | undefined
): { ok: true; gameState: SplashState } | { ok: false; error: string } {
    return validateCompleteLocalTickRoomBody(gameState);
}

export function applyLocalGameCompletion(
    game: GameRecord,
    gameState: SplashState
): CompleteLocalGameResult {
    return applyLocalTickRoomCompletion(game, gameState);
}

export async function completeLocalGame(
    gameId: string,
    gameState: SplashState | undefined,
    gameStorage: GameStorage
): Promise<CompleteLocalGameResult> {
    return completeLocalTickRoomGame(gameId, gameState, gameStorage);
}
