import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { WebHockeyState } from '$lib/game/entities/gameTypes';
import type { WebHockeyAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class WebHockeyRoomWebSocketClient extends TickRoomWebSocketClient<
    WebHockeyState,
    WebHockeyAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
