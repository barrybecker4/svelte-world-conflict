import type { RequestHandler } from './$types';
import { createHostStartHandler } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { handleApiError } from '#lib/server/api-utils.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { activateGameFromLobby, canHostStart } from '#lib/game/startFromLobby.js';
import type { GameRecord } from '#lib/game/types.js';

/** Rematch lobbies always set hostSlotIndex; coerce for the shared host-start handler. */
type HostStartGame = GameRecord & { hostSlotIndex: number };

export const POST: RequestHandler = createHostStartHandler<App.Platform, HostStartGame>({
    createStorage: platform => {
        const storage = GameStorage.create(platform as App.Platform);
        return {
            loadGame: async (gameId: string) => {
                const game = await storage.loadGame(gameId);
                if (!game) return null;
                return { ...game, hostSlotIndex: game.hostSlotIndex ?? 0 };
            },
            saveGame: (game, version) => storage.saveGame(game, version)
        };
    },
    canStart: canHostStart,
    activate: activateGameFromLobby,
    redactGame: game => game,
    notifyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'starting game')
}) as unknown as RequestHandler;
