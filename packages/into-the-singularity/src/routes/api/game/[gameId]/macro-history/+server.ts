import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { getGameState } from '$lib/server/game/GameLoopService';
import { getHumanPlayerIds, handleApiError, requirePlatform } from '$lib/server/api-utils';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { formatMacroHistoryResponse } from '$lib/server/routes/macroHistoryHelpers';

export const GET: RequestHandler = async ({ params, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const { gameId } = params;

        const fromMemory = getMacroDataFromMemory(gameId);
        if (fromMemory) {
            return json(formatMacroHistoryResponse(fromMemory.macroHistory, fromMemory.currentDate));
        }

        const fromStorage = await getMacroDataFromStorage(gameId, validPlatform);
        if (fromStorage === null) {
            return json({ error: 'Game not found' }, { status: 404 });
        }
        if (fromStorage === false) {
            return json({ error: 'Game state not initialized' }, { status: 500 });
        }
        return json(formatMacroHistoryResponse(fromStorage.macroHistory, fromStorage.currentDate));
    } catch (error) {
        return handleApiError(error, 'getting macro history', {
            gameId: params.gameId,
            platform
        });
    }
};

function getMacroDataFromMemory(gameId: string): { macroHistory: { date: Date | string; indicators: unknown }[]; currentDate: Date | string } | null {
    const inMemoryState = getGameState(gameId);
    if (!inMemoryState?.macroHistory) return null;
    return {
        macroHistory: inMemoryState.macroHistory,
        currentDate: inMemoryState.currentDate
    };
}

async function getMacroDataFromStorage(
    gameId: string,
    platform: App.Platform
): Promise<{ macroHistory: { date: string; indicators: unknown }[]; currentDate: string } | null | false> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) return null;
    if (!game.gameState) return false;
    const humanPlayerIds = getHumanPlayerIds(game);
    const humanIdsOptional = humanPlayerIds.size > 0 ? humanPlayerIds : undefined;
    const serialized = serializeGameState(game.gameState, humanIdsOptional);
    return {
        macroHistory: serialized.macroHistory || [],
        currentDate: serialized.currentDate
    };
}
