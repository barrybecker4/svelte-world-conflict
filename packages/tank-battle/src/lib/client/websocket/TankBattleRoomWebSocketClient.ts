import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { TankBattleState } from '$lib/game/entities/gameTypes';
import type { TankBattleAction } from '$lib/game/actions/types';
import { ROOM_WORKER_CONFIG } from '$lib/room-config';

export class TankBattleRoomWebSocketClient extends TickRoomWebSocketClient<
    TankBattleState,
    TankBattleAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
