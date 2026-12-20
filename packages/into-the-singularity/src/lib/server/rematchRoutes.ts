import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { handleApiError, generateGameId } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/websocket/WebSocketNotifications.js';
import { tryStartGameRoom } from '#lib/server/game/room/gameRoomClient.js';
import { activateSingularityRematch, createRematchRecord } from '#lib/game/rematch.js';
import type { GameRecord } from '#lib/game/types.js';
import { createRematchRouteKit } from 'multiplayer-framework/server';

let rematchPlatform: App.Platform | undefined;

type RematchGameRecord = GameRecord & {
    players: Array<GameRecord['players'][number] & { slotIndex: number }>;
};

function withSlotIndexes(game: GameRecord): RematchGameRecord {
    return {
        ...game,
        players: game.players.map((player, index) => ({
            ...player,
            slotIndex: typeof player.slotIndex === 'number' ? player.slotIndex : index
        }))
    };
}

function rematchStorage(platform: App.Platform) {
    rematchPlatform = platform;
    const storage = GameStorage.create(platform);
    return {
        loadGame: async (gameId: string) => {
            const game = await storage.loadGame(gameId);
            return game ? withSlotIndexes(game) : null;
        },
        saveGame: (game: RematchGameRecord, expectedLastUpdateAt?: number) =>
            storage.saveGame(game, expectedLastUpdateAt)
    };
}

async function notifyStarted(game: GameRecord): Promise<void> {
    await tryStartGameRoom(game, rematchPlatform);
    await WebSocketNotifications.lobbyGameRemoved(game.gameId);
    await WebSocketNotifications.gameStarted(game.gameId, game);
    await WebSocketNotifications.gameUpdate(game);
}

export const singularityRematchRoutes = createRematchRouteKit<App.Platform, RematchGameRecord>({
    createStorage: rematchStorage,
    generateGameId,
    createRematchRecord: (source, newGameId, now, initiatorSlotIndex) =>
        withSlotIndexes(createRematchRecord(source, newGameId, now, initiatorSlotIndex)),
    redactGame: game => game,
    activate: game => {
        activateSingularityRematch(game);
    },
    activateInPlace: true,
    onCreated: async ({ rematchGame, platform }) => {
        rematchPlatform = platform;
        await GameStatsService.create(platform).recordGameStarted(rematchGame);
        if (rematchGame.status === 'PENDING') {
            await WebSocketNotifications.lobbyGameCreated(rematchGame);
        }
        if (rematchGame.status === 'ACTIVE') {
            await notifyStarted(rematchGame);
        }
    },
    notifySourceUpdated: game => WebSocketNotifications.gameUpdate(game),
    notifyRosterChange: async (game, started) => {
        if (started && game.status === 'ACTIVE') {
            await notifyStarted(game);
            return;
        }
        await WebSocketNotifications.lobbyGameUpdated(game);
        await WebSocketNotifications.gameUpdate(game);
    },
    handleError: (error, operation) => handleApiError(error, operation)
});
