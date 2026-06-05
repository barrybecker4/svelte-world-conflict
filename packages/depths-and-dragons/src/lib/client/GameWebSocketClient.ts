import { WebSocketClient } from 'multiplayer-framework/client';
import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { DndGameState, DndOutgoingMessage, GameRecord } from '@dnd/game-core/types';
import { SESSION_WORKER_CONFIG } from '$lib/websocket-config';

export class GameWebSocketClient extends WebSocketClient<GameRecord, DndOutgoingMessage> {
    constructor(playerId?: string) {
        super(SESSION_WORKER_CONFIG, playerId);
    }

    sendChat(
        gameId: string,
        playerId: string,
        text: string,
        kind: 'speech' | 'action' | 'ooc' = 'speech',
        movementIntent?: MovementIntent
    ): void {
        this.send({ type: 'chat', gameId, playerId, kind, text, movementIntent });
    }

    requestPause(gameId: string, playerId: string): void {
        this.send({ type: 'pauseRequest', gameId, playerId });
    }

    ackPause(gameId: string, playerId: string): void {
        this.send({ type: 'pauseAck', gameId, playerId });
    }
}
