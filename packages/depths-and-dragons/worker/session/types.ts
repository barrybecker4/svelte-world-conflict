import type { ChatMessage } from '../../src/lib/game/types';

export interface Session {
    ws: WebSocket;
    gameId: string;
    playerId?: string;
    lastActivity: number;
}

export interface QueuedChat {
    msg: ChatMessage;
    gameId: string;
    threadId: string;
}

export function debounceKey(gameId: string, threadId: string): string {
    return `${gameId}:${threadId}`;
}
