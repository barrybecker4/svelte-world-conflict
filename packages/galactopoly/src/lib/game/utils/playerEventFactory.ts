import type { PlayerEventType, TokenType } from '#lib/game/entities/gameTypes.js';

export interface PlayerEventPayload {
    id: string;
    timestamp: number;
    playerSlotIndex: number;
    playerName: string;
    playerToken: TokenType;
    eventType: PlayerEventType;
    message: string;
}

export function createPlayerEvent(
    playerSlot: number,
    playerName: string,
    playerToken: TokenType,
    eventType: PlayerEventType,
    message: string
): PlayerEventPayload {
    return {
        id: `pe-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        timestamp: Date.now(),
        playerSlotIndex: playerSlot,
        playerName,
        playerToken,
        eventType,
        message
    };
}
