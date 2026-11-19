import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { WarfrontAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class WarfrontRoomWebSocketClient extends TickRoomWebSocketClient<WarfrontState, WarfrontAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
