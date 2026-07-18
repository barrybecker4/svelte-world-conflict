import type { RequestHandler } from './$types';
import { createLeavePendingGameHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { handleApiError } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';

export const POST: RequestHandler = createLeavePendingGameHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    notify: WebSocketNotifications,
    handleError: error => handleApiError(error, 'leaving game')
});
