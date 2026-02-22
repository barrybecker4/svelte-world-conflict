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
import type { GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);

        const gameId = params.gameId;
        if (!gameId) {
            return json({ error: 'Game ID required' }, { status: 400 });
        }

        const storage = GameStorage.create(validPlatform);
        // processGameTick returns the (possibly updated) game record directly, avoiding a second
        // storage.getGame() call that would load the full game state into memory again.
        // When it returns null (game completed or not found), load from storage so we can tell
        // the client to stop polling — otherwise clients that were hidden when the game ended
        // would poll indefinitely.
        let updatedGame = await processGameTick(gameId, storage);
        if (updatedGame === null) {
            const completedGame = await storage.getGame(gameId);
            if (completedGame?.status === 'COMPLETED') {
                updatedGame = completedGame;
            }
        }
        const stateChanged = updatedGame !== null;
        const updatedState = updatedGame?.gameState;

        // Ensure gameState is deserialized before serializing for response
        // getGame should deserialize it, but be defensive
        let serializedState: GameStateData | undefined = undefined;
        if (updatedState && updatedGame) {
            const deserialized = deserializeGameState(updatedState as any);
            const humanPlayerIds = getHumanPlayerIds(updatedGame);
            serializedState = serializeGameStateForResponse(
                deserialized,
                humanPlayerIds.size > 0 ? humanPlayerIds : undefined
            );
        }

        const winnerCompanyName = updatedGame ? getWinnerCompanyName(updatedGame) : null;

        return json({
            success: true,
            stateChanged,
            currentDate:
                updatedState?.currentDate instanceof Date
                    ? updatedState.currentDate.toISOString()
                    : updatedState?.currentDate,
            gameState: serializedState,
            status: updatedGame?.status,
            winnerCompanyId: updatedGame?.winnerCompanyId,
            winnerCompanyName: winnerCompanyName ?? undefined,
            endReason: updatedGame?.endReason,
            message: stateChanged ? 'Tick processed, state updated' : 'Tick processed, no changes'
        });
    } catch (error) {
        return handleApiError(error, 'processing game tick', { gameId: params.gameId, platform });
    }
};
