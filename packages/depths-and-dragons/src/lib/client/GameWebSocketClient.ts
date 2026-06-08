import { WebSocketClient } from 'multiplayer-framework/client';
    import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
    import type { OocIntent } from '@dnd/game-core/chat/oocIntent';
    import type { DndOutgoingMessage, GameRecord } from '@dnd/game-core/types';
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
        movementIntent?: MovementIntent,
        oocIntent?: OocIntent
    ): void {
        this.send({ type: 'chat', gameId, playerId, kind, text, movementIntent, oocIntent });
    }

    requestPause(gameId: string, playerId: string): void {
        this.send({ type: 'pauseRequest', gameId, playerId });
    }

    ackPause(gameId: string, playerId: string): void {
        this.send({ type: 'pauseAck', gameId, playerId });
    }

    commitLevelUp(
        gameId: string,
        playerId: string,
        step: 'hp' | 'asi' | 'spell',
        choices: Record<string, unknown>
    ): void {
        this.send({ type: 'levelUpCommit', gameId, playerId, step, choices });
    }

    previewLevelUpHpRoll(gameId: string, playerId: string): void {
        this.send({ type: 'levelUpPreviewRoll', gameId, playerId });
    }
}
