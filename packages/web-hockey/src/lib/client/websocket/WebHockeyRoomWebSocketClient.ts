import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class WebHockeyRoomWebSocketClient extends TickRoomWebSocketClient<
    WebHockeyState,
    WebHockeyAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
