import type { GameRecord } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';

export function notifyGameUpdateSafe(game: GameRecord, gameId: string): void {
    const promise = WebSocketNotifications.gameUpdate(game);
    promise.catch(error => {
        const isIgnorable =
            error instanceof Error && (error.name === 'AbortError' || error.message.includes('fetch failed'));
        if (isIgnorable) {
            return;
        }
        logger.error(`Unexpected error in notification for game ${gameId}:`, error);
    });
}
