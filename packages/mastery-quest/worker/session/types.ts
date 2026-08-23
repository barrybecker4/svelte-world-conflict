export interface Session {
    ws: WebSocket;
    gameId: string;
    slotIndex?: number;
    lastActivity: number;
}

/** Persisted on each hibernatable WebSocket so sessions survive DO eviction. */
export interface SessionAttachment {
    sessionId: string;
    gameId: string;
    slotIndex?: number;
    lastActivity: number;
}

/** Close idle sockets; with hibernation this is hygiene, not the main cost fix. */
export const SESSION_IDLE_TIMEOUT_MS = 15 * 60 * 1000;
/** How often the DO alarm sweeps for idle connections. */
export const SESSION_IDLE_ALARM_MS = 60 * 1000;

export function debounceKey(gameId: string, slotIndex: number): string {
    return `${gameId}:${slotIndex}`;
}

export interface QueuedMessage {
    gameId: string;
    slotIndex: number;
    text: string;
    kind: 'answer' | 'helpRequest' | 'question';
    timestamp: number;
}
