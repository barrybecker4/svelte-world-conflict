import { GameStateStore } from './GameStateStore';
import { RoomCodeStore } from './RoomCodeStore';
import type { WebSocketServerEnv } from './WebSocketServer';

/**
 * Singleton Durable Object that stores all game state keyed by gameId.
 * Storage keys: record:${gameId}, record:${gameId}_meta. Scoped room codes use the room_codes table.
 * When a game is completed or deleted, DELETE /state?gameId=X removes the key and frees the blob,
 * avoiding accumulation of old game state in local dev (where DO instances are not evicted).
 * A delayed delete is carried out by the alarm.
 */
export class SharedGameStateDO {
    private readonly store: GameStateStore;
    private readonly roomCodes: RoomCodeStore;

    constructor(state: DurableObjectState, _env: WebSocketServerEnv) {
        this.roomCodes = new RoomCodeStore(state.storage);
        this.store = new GameStateStore(state.storage, this.roomCodes);
    }

    async fetch(request: Request): Promise<Response> {
        if (new URL(request.url).pathname === '/room-code') return this.roomCodes.handleRequest(request);
        return this.store.handleRequest(request);
    }

    async alarm(): Promise<void> {
        await this.store.purgeExpired();
    }
}
