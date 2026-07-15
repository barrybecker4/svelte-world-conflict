import { createNamedSeatPartyRouteKit } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForSlot } from '$lib/game/redact';
import { PLAYER_COLORS } from '$lib/game/constants';
import { applyJoin } from '$lib/server/lobby/applyJoin';
import { handleApiError } from '$lib/server/api-utils';

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    playerColors: PLAYER_COLORS,
    onSuccess: async ({ game, platform }) => {
        const stats = GameStatsService.create(platform as App.Platform);
        await stats.recordPlayersSeen(game);
        if (game.status === 'ACTIVE') {
            await stats.recordGameStarted(game);
        }
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForSlot(game, joinSlot) : game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handlePlayerEventError: error => handleApiError(error, 'player event')
});
