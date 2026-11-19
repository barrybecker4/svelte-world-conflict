import { TickRoomWebSocketClient } from 'multiplayer-framework/client';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
import type { TankBattleAction } from '#lib/game/actions/types.js';
import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

export class TankBattleRoomWebSocketClient extends TickRoomWebSocketClient<
    TankBattleState,
    TankBattleAction
> {
    constructor() {
        super(ROOM_WORKER_CONFIG);
    }
}
