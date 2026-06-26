/**
 * World Conflict-specific wrapper around the framework WebSocketClient
 */
import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { GameStateData } from '$lib/game/entities/gameTypes';
import type { WorldConflictAction } from '$lib/game/actions/types';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export type WorldConflictGameSnapshotMessage = GameSnapshotMessage<GameStateData>;
export type WorldConflictGameActionMessage = GameActionMessage<WorldConflictAction>;
export type WorldConflictMessage = BaseMessage;

export class GameWebSocketClient extends WebSocketClient<GameStateData, WorldConflictMessage> {
    constructor(playerId?: string) {
        super(WEBSOCKET_CONFIG, playerId);
    }

    onGameSnapshot(callback: (msg: WorldConflictGameSnapshotMessage) => void): void {
        this.on('gameSnapshot', callback);
    }

    onGameAction(callback: (msg: WorldConflictGameActionMessage) => void): void {
        this.on('gameAction', callback);
    }
}
