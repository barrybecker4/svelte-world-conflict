import type { GameRecord } from '$lib/game/types';
import { WorkerGameRecordStore } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketWorkerGameRecordStore extends WorkerGameRecordStore<GameRecord> {
    constructor() {
        super({
            websocketConfig: WEBSOCKET_CONFIG,
            useLocal: () => !!(import.meta.env.DEV ?? false)
        });
    }
}
