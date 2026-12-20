import { goto } from '$app/navigation';
import { playPath } from 'shared-ui';
import { GameApiClient, type CreateGameResponse } from '#lib/client/api/GameApiClient.js';
import { saveGameCreator } from '#lib/client/stores/clientStorage.js';
import type { GameSettings, PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { logger } from 'multiplayer-framework/shared';

export type CreateGameDetail = {
    playerSlots: PlayerSlot[];
    settings: GameSettings;
};

export type CreateAndEnterDeps = {
    createGame?: typeof GameApiClient.createGame;
    saveCreator?: typeof saveGameCreator;
    navigate?: (url: string) => Promise<void>;
};

export async function createAndEnterGame(
    playerName: string,
    detail: CreateGameDetail,
    deps: CreateAndEnterDeps = {}
): Promise<{ ok: true; result: CreateGameResponse } | { ok: false; error: string }> {
    const createGame = deps.createGame ?? GameApiClient.createGame.bind(GameApiClient);
    const saveCreator = deps.saveCreator ?? saveGameCreator;
    const navigate = deps.navigate ?? ((url: string) => goto(url));

    try {
        const result = await createGame({
            playerName,
            gameType: 'MULTIPLAYER',
            playerSlots: detail.playerSlots,
            settings: detail.settings
        });

        saveCreator(result.gameId, {
            playerId: result.player.slotIndex.toString(),
            playerSlotIndex: result.player.slotIndex,
            playerName: result.player.name,
            isCreator: true
        });

        await navigate(playPath(result.gameId));
        return { ok: true, result };
    } catch (err) {
        const error = err instanceof Error ? err.message : 'Failed to create game';
        logger.error(error);
        return { ok: false, error };
    }
}
