import {
    applyLocalTickRoomCompletion,
    completeLocalTickRoomGame,
    validateCompleteLocalTickRoomBody,
    type CompleteLocalTickRoomResult
} from 'multiplayer-framework/server';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';

export type CompleteLocalGameResult = CompleteLocalTickRoomResult;

export function validateCompleteLocalBody(
    gameState: WarfrontState | undefined
): { ok: true; gameState: WarfrontState } | { ok: false; error: string } {
    return validateCompleteLocalTickRoomBody(gameState);
}

export function applyLocalGameCompletion(
    game: GameRecord,
    gameState: WarfrontState
): CompleteLocalGameResult {
    return applyLocalTickRoomCompletion(game, gameState);
}

export async function completeLocalGame(
    gameId: string,
    gameState: WarfrontState | undefined,
    gameStorage: GameStorage
): Promise<CompleteLocalGameResult> {
    return completeLocalTickRoomGame(gameId, gameState, gameStorage);
}
