import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { WarfrontState } from '$lib/game/entities/gameTypes';
import type { WarfrontAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class WarfrontRoomWebSocketClient extends TickRoomWebSocketClient<WarfrontState, WarfrontAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
