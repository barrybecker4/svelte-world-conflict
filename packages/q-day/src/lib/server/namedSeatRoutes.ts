import { createNamedSeatPartyRouteKit, createNamedSeatLobbyReadyApplyJoin } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { activateGameFromLobby, canHostStart } from '#lib/game/startFromLobby.js';
import type { GameRecord, Player } from '#lib/game/types.js';

const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart: canHostStart,
    activateGameFromLobby
});

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    includePlayerEvent: false,
    onSuccess: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordPlayersSeen(game);
    },
    redactForResponse: (game, joinSlot) => redactGameForSlot(game, joinSlot),
    notifyClosed: gameId => WebSocketNotifications.notifyLobbyClosed(gameId),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
