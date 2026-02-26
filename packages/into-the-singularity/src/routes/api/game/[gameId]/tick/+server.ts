/**
 * Process a game tick (for testing or manual triggering)
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
    getHumanPlayerIds,
    handleApiError,
    requirePlatform,
    serializeGameStateForResponse
} from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { processGameTick } from '$lib/server/game/GameLoopService';
import { getWinnerCompanyName } from '$lib/server/game/getWinnerCompanyName';
import type { GameRecord, GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Game ID required' }, { status: 400 });
        }

        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        const updatedGame = await getUpdatedGameAfterTick(gameId, storage);
        const stateChanged = updatedGame !== null;
        const serializedState = getSerializedStateForResponse(updatedGame);
        const winnerCompanyName = getWinnerNameOrNull(updatedGame);
        const payload = buildTickResponsePayload(
            stateChanged,
            updatedGame,
            serializedState,
            winnerCompanyName
        );
        return json(payload);
    } catch (error) {
        return handleApiError(error, 'processing game tick', { gameId: params.gameId, platform });
    }
};

async function getUpdatedGameAfterTick(
    gameId: string,
    storage: GameStorage
): Promise<GameRecord | null> {
    const result = await processGameTick(gameId, storage);
    if (result !== null) {
        return result;
    }
    const completedGame = await storage.getGame(gameId);
    if (completedGame?.status === 'COMPLETED') {
        return completedGame;
    }
    return null;
}

function getSerializedStateForResponse(
    updatedGame: GameRecord | null
): GameStateData | undefined {
    if (!updatedGame?.gameState) {
        return undefined;
    }
    const rawState = updatedGame.gameState;
    const deserialized = deserializeGameState(rawState as any);
    const humanPlayerIds = getHumanPlayerIds(updatedGame);
    const humanIds = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
    return serializeGameStateForResponse(deserialized, humanIds);
}

function getWinnerNameOrNull(updatedGame: GameRecord | null): string | null {
    if (!updatedGame) return null;
    return getWinnerCompanyName(updatedGame);
}

function buildTickResponsePayload(
    stateChanged: boolean,
    updatedGame: GameRecord | null,
    serializedState: GameStateData | undefined,
    winnerCompanyName: string | null
): Record<string, unknown> {
    const updatedState = updatedGame?.gameState;
    const currentDateRaw = updatedState?.currentDate;
    const currentDate =
        currentDateRaw instanceof Date ? currentDateRaw.toISOString() : currentDateRaw;
    const message = stateChanged ? 'Tick processed, state updated' : 'Tick processed, no changes';
    return {
        success: true,
        stateChanged,
        currentDate,
        gameState: serializedState,
        status: updatedGame?.status,
        winnerCompanyId: updatedGame?.winnerCompanyId,
        winnerCompanyName: winnerCompanyName ?? undefined,
        endReason: updatedGame?.endReason,
        message
    };
}
