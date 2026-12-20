import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { tryStartGameRoom } from '#lib/server/game/room/gameRoomClient.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifications.js';
import { logger } from 'multiplayer-framework/shared';
import {
    ensurePlayerSetups,
    fillUnfilledOpenSlotsWithEasyAi,
    initializeGameForStart,
    prepareActiveSlots,
    validateStartRequest
} from '#lib/server/game/lifecycle/gameStartHelpers.js';
import { handleGameIdRoute } from '#lib/server/routes/gameRouteShell.js';

export const POST: RequestHandler = handleGameIdRoute('starting game', async ({ gameId, platform }) => {
    const gameStorage = GameStorage.create(platform);
    const game = await gameStorage.getGame(gameId);
    if (!game) {
        return json({ error: 'Game not found' }, { status: 404 });
    }

    validateStartRequest(game);
    fillUnfilledOpenSlotsWithEasyAi(game);
    const activeSlots = prepareActiveSlots(game);
    const playerSetups = ensurePlayerSetups(game.players, game.playerSetups, activeSlots);
    initializeGameForStart(game, activeSlots, playerSetups);

    await gameStorage.saveGame(game, game.lastUpdateAt);
    await tryStartGameRoom(game, platform);
    await WebSocketNotifications.lobbyGameRemoved(gameId);
    await WebSocketNotifications.gameStarted(gameId, game);
    await WebSocketNotifications.gameUpdate(game);

    logger.info(`Game ${gameId} started with ${activeSlots.length} players`);
    return json({ success: true, gameId, status: 'ACTIVE' });
});
