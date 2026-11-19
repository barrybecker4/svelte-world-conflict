import { loadGameCreator, removeGameCreator } from '#lib/client/stores/clientStorage.js';

export interface WaitingRoomCreatorState {
    playerId: string | null;
    playerSlotIndex: number | null;
    isCreator: boolean;
}

export function loadWaitingRoomCreator(gameId: string): WaitingRoomCreatorState {
    const creatorInfo = loadGameCreator(gameId);
    if (!creatorInfo) {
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
