import type { RequestHandler } from './$types';
import { createPendingDisconnectPlayerEventHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { handleApiError } from '$lib/server/api-utils';

export const POST: RequestHandler = createPendingDisconnectPlayerEventHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    emptySeatForSlot: slotIndex => ({
        slotIndex,
        name: '',
        color: PLAYER_COLORS[slotIndex] ?? PLAYER_COLORS[0]!,
        isAI: false
    }),
    notifyLobbyRosterChange: (game, started) =>
        WebSocketNotifications.notifyLobbyRosterChange(game, started),
    handleError: error => handleApiError(error, 'player event')
});
