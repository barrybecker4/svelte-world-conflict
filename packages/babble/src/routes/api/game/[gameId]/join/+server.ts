import type { RequestHandler } from './$types';
import { createNamedSeatJoinHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { redactGameForSlot } from '$lib/game/redact';
import { applyJoin } from '$lib/game/lobby/applyJoin';

export const POST: RequestHandler = createNamedSeatJoinHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    onSuccess: async ({ game, platform }) => {
        const stats = GameStatsService.create(platform as App.Platform);
        await stats.recordPlayersSeen(game);
        if (game.status === 'ACTIVE') {
            await stats.recordGameStarted(game);
        }
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForSlot(game, joinSlot) : game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
