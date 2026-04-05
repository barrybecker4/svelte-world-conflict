import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, parseValidGameIdParam, requirePlatform } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { processGameTick } from '$lib/server/game/loop/GameLoopService';
import { getWinnerCompanyName } from '$lib/server/game/lifecycle/getWinnerCompanyName';
import type { GameRecord } from '$lib/game/types';
import { buildTickResponsePayload, getSerializedStateForResponse } from '$lib/server/routes/tickResponse';

export const POST: RequestHandler = async ({ params, platform }) => {
    try {
        const parsed = parseValidGameIdParam(params.gameId);
        if (!parsed.ok) {
            return parsed.response;
        }
        const { gameId } = parsed;

        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        const updatedGame = await getUpdatedGameAfterTick(gameId, storage);
        const stateChanged = updatedGame !== null;
        const serializedState = getSerializedStateForResponse(updatedGame);
        const winnerCompanyName = getWinnerNameOrNull(updatedGame);
        const payload = buildTickResponsePayload(stateChanged, updatedGame, serializedState, winnerCompanyName);
        return json(payload);
    } catch (error) {
        return handleApiError(error, 'processing game tick', { gameId: params.gameId, platform });
    }
};

async function getUpdatedGameAfterTick(gameId: string, storage: GameStorage): Promise<GameRecord | null> {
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

function getWinnerNameOrNull(updatedGame: GameRecord | null): string | null {
    if (!updatedGame) return null;
    return getWinnerCompanyName(updatedGame);
}
