import type { GameRecord } from '@dnd/game-core/types';
import type { SessionGameCache } from './gameCache';

/** Load game for a WebSocket handler; cache handles Pages recovery. */
export async function resolveGameForHandler(
    gameCache: SessionGameCache,
    gameId: string
): Promise<GameRecord | null> {
    return gameCache.loadGameForSession(gameId);
}
