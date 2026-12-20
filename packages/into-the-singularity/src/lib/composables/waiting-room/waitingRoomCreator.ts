import { loadGameCreator, removeGameCreator } from '#lib/client/stores/clientStorage.js';
import type { PlayerRecord } from '#lib/game/types.js';

export interface WaitingRoomCreatorState {
    playerId: string | null;
    playerSlotIndex: number | null;
    isCreator: boolean;
}

export function loadWaitingRoomCreator(gameId: string, players?: PlayerRecord[]): WaitingRoomCreatorState {
    const creatorInfo = loadGameCreator(gameId);
    if (
        !creatorInfo ||
        (players && !players.some(p => p.playerId === creatorInfo.playerId && p.slotIndex === creatorInfo.playerSlotIndex))
    ) {
        return {
            playerId: null,
            playerSlotIndex: null,
            isCreator: false
        };
    }

    return {
        playerId: creatorInfo.playerId ?? null,
        playerSlotIndex: creatorInfo.playerSlotIndex ?? null,
        isCreator: creatorInfo.isCreator === true
    };
}

export function clearWaitingRoomCreator(gameId: string): void {
    removeGameCreator(gameId);
}
