import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SpaceWarState } from '$lib/game/entities/gameTypes';
import type { SpaceWarAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class SpaceWarRoomWebSocketClient extends TickRoomWebSocketClient<SpaceWarState, SpaceWarAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
