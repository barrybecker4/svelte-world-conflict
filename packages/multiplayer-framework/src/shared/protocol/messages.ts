/**
 * Core WebSocket wire message types.
 */

export interface BaseMessage {
    type: string;
    timestamp?: number;
}

/** Game state envelope shared by snapshot and update messages. */
export interface GameStateMessage<TGameState = unknown> extends BaseMessage {
    gameId: string;
    gameState: TGameState;
    /** When set (e.g. from GameRecord), clients can ignore strictly older snapshots. */
    lastUpdateAt?: number;
    /** Monotonic action sequence this snapshot reflects (action-sync games). */
    seq?: number;
}

export interface SubscribeMessage extends BaseMessage {
    type: 'subscribe';
    gameId: string;
    playerId?: string;
}

export interface SubscribedMessage extends BaseMessage {
    type: 'subscribed';
    gameId: string;
}

export interface UnsubscribeMessage extends BaseMessage {
    type: 'unsubscribe';
}

export interface UnsubscribedMessage extends BaseMessage {
    type: 'unsubscribed';
    gameId: string;
}

export interface PingMessage extends BaseMessage {
    type: 'ping';
    timestamp: number;
}

export interface PongMessage extends BaseMessage {
    type: 'pong';
    timestamp: number;
}

export interface ErrorMessage extends BaseMessage {
    type: 'error';
    error: string;
    /** @deprecated Use `error` property instead */
    gameState?: {
        error: string;
    };
}

export interface GameUpdateMessage<TGameState = unknown> extends GameStateMessage<TGameState> {
    type: 'gameUpdate';
}

export interface GameStartedMessage<TGameState = unknown> extends GameStateMessage<TGameState> {
    type: 'gameStarted';
}

export interface PlayerJoinedMessage<TGameState = unknown> extends GameStateMessage<TGameState> {
    type: 'playerJoined';
}

export interface GameEndedMessage<TGameState = unknown> extends GameStateMessage<TGameState> {
    type: 'gameEnded';
}
