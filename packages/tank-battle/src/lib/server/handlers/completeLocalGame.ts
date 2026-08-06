import {
    applyLocalTickRoomCompletion,
    completeLocalTickRoomGame,
    validateCompleteLocalTickRoomBody,
    type CompleteLocalTickRoomResult
} from 'multiplayer-framework/server';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '$lib/server/storage/GameStorage';
import type { GameRecord } from '$lib/server/storage/types';

export type CompleteLocalGameResult = CompleteLocalTickRoomResult;

export function validateCompleteLocalBody(
    gameState: TankBattleState | undefined
): { ok: true; gameState: TankBattleState } | { ok: false; error: string } {
    return validateCompleteLocalTickRoomBody(gameState);
}

export function applyLocalGameCompletion(
    game: GameRecord,
    gameState: TankBattleState
): CompleteLocalGameResult {
    return applyLocalTickRoomCompletion(game, gameState);
}

export async function completeLocalGame(
    gameId: string,
    gameState: TankBattleState | undefined,
    gameStorage: GameStorage
): Promise<CompleteLocalGameResult> {
    return completeLocalTickRoomGame(gameId, gameState, gameStorage);
}
