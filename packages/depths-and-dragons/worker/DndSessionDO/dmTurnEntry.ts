import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { getWorkerAuthConfig } from '../auth/authConfig';
import { isHostEntitled } from '../auth/authEntitlement';
import type { DndWorkerEnv } from '../env';
import { executeDmTurn } from '../dmTurn/runDmTurn';
import type { DmTurnHost } from '../dmTurn/types';

export async function runDmTurnWithEntitlement(
    env: DndWorkerEnv,
    host: DmTurnHost,
    gameId: string,
    threadId: string,
    userBatch: ChatMessage[],
    loadGame: (gameId: string) => Promise<GameRecord | null>,
    broadcastError: (gameId: string, threadId: string, message: string, game?: GameRecord) => void
): Promise<void> {
    const game = await loadGame(gameId);
    if (!game) throw new Error('Game not found');
    if (game.status !== 'ACTIVE') {
        throw new Error(`Game is not active (status=${game.status})`);
    }
    if (env.AUTH_KV && game.hostUserId && game.hostEntitled !== true) {
        const config = getWorkerAuthConfig(env as unknown as Record<string, unknown>);
        const entitled = await isHostEntitled(env.AUTH_KV, game.hostUserId, config);
        if (!entitled) {
            broadcastError(gameId, threadId, 'Host subscription required', game);
            return;
        }
    }
    await executeDmTurn(host, gameId, threadId, userBatch, loadGame, game);
}
