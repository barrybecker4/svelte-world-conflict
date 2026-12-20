import {
    createNamedSeatPartyRouteKit,
    createNamedSeatLobbyReadyApplyJoin,
    findPlayerSlotByName
} from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { redactGameForApi } from '#lib/game/wire/redact.js';
import { activateGameFromLobby, isLobbyReadyToStart } from '#lib/game/lifecycle/startFromLobby.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { handleApiError } from '#lib/server/api-utils.js';

const applyJoin = createNamedSeatLobbyReadyApplyJoin<GameRecord, Player>({
    colors: PLAYER_COLORS,
    isLobbyReadyToStart,
    activateGameFromLobby
});

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    maxAttempts: 10,
    allowRejoinOnActive: (game, playerName) => {
        const existingSlot = findPlayerSlotByName(game.players, playerName);
        if (existingSlot === null) return null;
        const joinedPlayer = game.players.find(p => p.slotIndex === existingSlot && p.name === playerName);
        if (!joinedPlayer) return null;
        return { player: joinedPlayer, joinSlot: existingSlot };
    },
    onSuccess: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordPlayersSeen(game);
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForApi(game, joinSlot) : game),
    notifyClosed: gameId => WebSocketNotifications.notifyLobbyClosed(gameId),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handlePlayerEventError: error => handleApiError(error, 'player event')
});
