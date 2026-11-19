import {
    applyLocalTickRoomCheckpoint,
    checkpointLocalTickRoomGame,
    validateCheckpointLocalTickRoomBody,
    type CheckpointLocalTickRoomResult
} from 'multiplayer-framework/server';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { GameStorage } from '#lib/server/storage/GameStorage.js';
import type { GameRecord } from '#lib/server/storage/types.js';

export type CheckpointLocalGameResult = CheckpointLocalTickRoomResult;

export function validateCheckpointLocalBody(
    gameState: WarfrontState | undefined
): { ok: true; gameState: WarfrontState } | { ok: false; error: string } {
    return validateCheckpointLocalTickRoomBody(gameState);
}

export function applyLocalGameCheckpoint(
    game: GameRecord,
    gameState: WarfrontState
): CheckpointLocalGameResult {
    return applyLocalTickRoomCheckpoint(game, gameState);
}

export async function checkpointLocalGame(
    gameId: string,
    gameState: WarfrontState | undefined,
    gameStorage: GameStorage
): Promise<CheckpointLocalGameResult> {
    return checkpointLocalTickRoomGame(gameId, gameState, gameStorage);
}
