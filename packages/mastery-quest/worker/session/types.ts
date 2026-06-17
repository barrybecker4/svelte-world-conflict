export interface Session {
    ws: WebSocket;
    gameId: string;
    slotIndex?: number;
    lastActivity: number;
}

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
