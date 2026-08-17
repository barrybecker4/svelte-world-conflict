import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SplashState } from '$lib/game/entities/gameTypes';
import type { SplashAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class SplashRoomWebSocketClient extends TickRoomWebSocketClient<SplashState, SplashAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
