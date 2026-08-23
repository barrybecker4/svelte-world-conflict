import type { ChatMessage } from '@dnd/game-core/types';

export interface Session {
    ws: WebSocket;
    gameId: string;
    playerId?: string;
    lastActivity: number;
}

/** Persisted on each hibernatable WebSocket so sessions survive DO eviction. */
export interface SessionAttachment {
    sessionId: string;
    gameId: string;
    playerId?: string;
    lastActivity: number;
}

/** Close idle sockets; with hibernation this is hygiene, not the main cost fix. */
export const SESSION_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
/** How often the DO alarm sweeps for idle connections. */
export const SESSION_IDLE_ALARM_MS = 60 * 1000;

export interface QueuedChat {
    msg: ChatMessage;
    gameId: string;
    threadId: string;
}

export function debounceKey(gameId: string, threadId: string): string {
    return `${gameId}:${threadId}`;
}
