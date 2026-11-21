import { createTickRoomPagesClient, type TickRoomPagesClient } from 'multiplayer-framework/server';
import type { GameRecord } from '#lib/server/storage/types.js';

export const WEB_HOCKEY_ROOM_CLIENT_CONFIG = {
    internalOrigin: 'https://web-hockey-room.internal',
    serviceBindingEnvKey: 'WEB_HOCKEY_ROOM_SERVICE',
    localBaseUrlDefault: 'http://127.0.0.1:8795',
    errorLabel: 'WebHockeyRoom'
} as const;

/** Thin adapter over Tick Room Pages Client for resign routes and GameStorage. */
export class WebHockeyRoomClient implements TickRoomPagesClient<GameRecord> {
    private readonly client: TickRoomPagesClient<GameRecord>;

    constructor(platform?: App.Platform) {
        this.client = createTickRoomPagesClient({ platform, ...WEB_HOCKEY_ROOM_CLIENT_CONFIG });
    }

    static create(platform?: App.Platform): WebHockeyRoomClient {
        return new WebHockeyRoomClient(platform);
    }

    start(gameRecord: GameRecord): Promise<void> {
        return this.client.start(gameRecord);
    }

    tryStart(gameRecord: GameRecord): Promise<boolean> {
        return this.client.tryStart(gameRecord);
    }

    loadGame(gameId: string): Promise<GameRecord | null> {
        return this.client.loadGame(gameId);
    }

    stop(gameId: string): Promise<void> {
        return this.client.stop(gameId);
    }

    resign(gameId: string, slotIndex: number): Promise<void> {
        return this.client.resign(gameId, slotIndex);
    }

    notifyRematch(gameId: string, rematchGameId: string): Promise<void> {
        return this.client.notifyRematch(gameId, rematchGameId);
    }
}
