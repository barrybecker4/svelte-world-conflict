import type { BaseMessage } from './messages';

export interface NotificationPayload<TMessage extends BaseMessage = BaseMessage> {
    gameId: string;
    message: TMessage;
}

export interface NotificationResponse {
    success: boolean;
    sentCount: number;
    gameId: string;
}

export interface PlayerEventPayload {
    type: 'disconnect' | 'reconnect';
    playerId: string;
    timestamp: number;
}
