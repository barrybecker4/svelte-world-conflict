import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SplashState } from '#lib/game/entities/gameTypes.js';
import type { SplashAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class SplashRoomWebSocketClient extends TickRoomWebSocketClient<SplashState, SplashAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
