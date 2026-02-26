import { GameStateStore } from './GameStateStore';
import type { WebSocketServerEnv } from './WebSocketServer';

/**
 * Singleton Durable Object that stores all game state keyed by gameId.
 * Storage keys: record:${gameId}, record:${gameId}_meta.
 * When a game is completed or deleted, DELETE /state?gameId=X removes the key and frees the blob,
 * avoiding accumulation of old game state in local dev (where DO instances are not evicted).
 */
export class SharedGameStateDO {
    private state: DurableObjectState;
    private env: WebSocketServerEnv;
    private store: GameStateStore;

    constructor(state: DurableObjectState, env: WebSocketServerEnv) {
        this.state = state;
        this.env = env;
        this.store = new GameStateStore(state.storage);
    }

    async fetch(request: Request): Promise<Response> {
        return this.store.handleRequest(request);
    }
}
