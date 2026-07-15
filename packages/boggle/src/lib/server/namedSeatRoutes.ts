import {
    createNamedSeatPartyRouteKit,
    createNamedSeatLobbyReadyApplyJoin
} from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { redactGameForApi } from '$lib/game/redact';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/startFromLobby';
import type { GameRecord, Player } from '$lib/game/types';
import { handleApiError } from '$lib/server/api-utils';

const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart,
    activateGameFromLobby
});

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    playerColors: PLAYER_COLORS,
    onSuccess: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordPlayersSeen(game);
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForApi(game, joinSlot) : game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handlePlayerEventError: error => handleApiError(error, 'player event')
});
