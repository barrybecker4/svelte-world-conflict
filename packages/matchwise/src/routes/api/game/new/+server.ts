import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { createNewGameRecord } from '$lib/game/initialState';
import { handleApiError, generateGameId } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { resolveCreateGameOptions } from '$lib/game/gameOptions';
import { parseCreateGameBody } from '$lib/server/requestBodies';
import { requirePlatform } from 'multiplayer-framework/server';

export const POST: RequestHandler = async ({ request, platform }) => {
    try {
        const parsed = parseCreateGameBody(await request.json());
        if (!parsed.ok) {
            return json({ error: parsed.error }, { status: parsed.status });
        }

        const { maxPlayers, settings } = resolveCreateGameOptions(parsed.value);
        const gameId = generateGameId();
        const game = createNewGameRecord(gameId, parsed.value.playerName, maxPlayers, PLAYER_COLORS, settings);

        const plat = requirePlatform(platform);
        const storage = GameStorage.create(plat);
        await storage.saveGame(game);
        await GameStatsService.create(plat).recordGameStarted(game);

        await WebSocketNotifications.lobbyGameCreated(game);

        return json({
            gameId,
            playerSlotIndex: 0,
            player: game.players[0],
            game,
            message: 'Game created'
        });
    } catch (error) {
        return handleApiError(error, 'creating game');
    }
};
