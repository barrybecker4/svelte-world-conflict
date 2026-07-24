import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SnakeState } from '$lib/game/entities/gameTypes';
import type { SnakeAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class SnakeRoomWebSocketClient extends TickRoomWebSocketClient<
    SnakeState,
    SnakeAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
