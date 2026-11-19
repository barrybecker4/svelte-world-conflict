import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
import type { SpaceWarAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class SpaceWarRoomWebSocketClient extends TickRoomWebSocketClient<SpaceWarState, SpaceWarAction> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
