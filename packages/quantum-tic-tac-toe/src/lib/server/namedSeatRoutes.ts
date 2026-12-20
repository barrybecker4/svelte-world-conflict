import {
    createNamedSeatPartyRouteKit,
    createNamedSeatLobbyReadyApplyJoin
} from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import type { GameRecord, Player } from '#lib/game/types.js';

const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    activateGameFromLobby
});

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    includePlayerEvent: false,
    redactForResponse: game => game,
    notifyClosed: gameId => WebSocketNotifications.notifyLobbyClosed(gameId),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
