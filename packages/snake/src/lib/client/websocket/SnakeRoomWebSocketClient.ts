import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';
import type { SnakeAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class SnakeRoomWebSocketClient extends TickRoomWebSocketClient<
    SnakeState,
    SnakeAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
