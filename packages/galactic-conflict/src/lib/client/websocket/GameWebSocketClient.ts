/**
 * Thin typed wrapper around framework WebSocketClient (action-sync).
 * Stale-gameId / ACTIVE gameUpdate filtering lives in GalacticConflictGame.svelte.
 */
import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import type { GalacticGameStateData } from '#lib/game/entities/gameTypes.js';
import type { GalacticConflictAction } from '#lib/game/actions/types.js';

export type GalacticConflictGameSnapshotMessage = GameSnapshotMessage<GalacticGameStateData>;
export type GalacticConflictGameActionMessage = GameActionMessage<GalacticConflictAction>;
export type GalacticConflictMessage = BaseMessage;

export type GameUpdateHandler = (gameState: GalacticGameStateData, message?: GalacticConflictMessage) => void;
export type GameActionHandler = (msg: GalacticConflictGameActionMessage) => void;
export type GameSnapshotHandler = (msg: GalacticConflictGameSnapshotMessage) => void;

export class GameWebSocketClient extends WebSocketClient<GalacticGameStateData, GalacticConflictMessage> {
    constructor(playerId?: string) {
        super(WEBSOCKET_CONFIG, playerId);
    }

    onGameSnapshot(callback: GameSnapshotHandler): void {
        this.on('gameSnapshot', callback);
    }

    onGameAction(callback: GameActionHandler): void {
        this.on('gameAction', callback);
    }
}

let clientInstance: GameWebSocketClient | null = null;

export function getWebSocketClient(): GameWebSocketClient {
    if (!clientInstance) {
        clientInstance = new GameWebSocketClient();
    }
    return clientInstance;
}

export function resetWebSocketClientForTests(): void {
    clientInstance = null;
}
