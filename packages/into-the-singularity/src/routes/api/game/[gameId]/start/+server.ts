import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { startGameLoop } from '$lib/server/game/loop/GameLoopService';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import {
    ensurePlayerSetups,
    fillUnfilledOpenSlotsWithEasyAi,
    initializeGameForStart,
    prepareActiveSlots,
    validateStartRequest
} from '$lib/server/game/lifecycle/gameStartHelpers';
import { handleGameIdRoute } from '$lib/server/routes/gameRouteShell';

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

    await gameStorage.saveGame(game);
    await startGameLoop(gameId, gameStorage);
    await WebSocketNotifications.lobbyGameRemoved(gameId);
    await WebSocketNotifications.gameStarted(gameId, game);

    logger.info(`Game ${gameId} started with ${activeSlots.length} players`);
    return json({ success: true, gameId, status: 'ACTIVE' });
});
