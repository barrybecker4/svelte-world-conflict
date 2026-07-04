import { getSlotInfoFromGame, type BaseSlotInfo } from 'shared-ui';
import type { PendingGameData } from '$lib/game/entities/gameTypes';

export interface WaitingRoomSlotInfo extends BaseSlotInfo {
    color: string;
}

export interface WaitingRoomSlotInfoOptions {
    currentPlayerId: number | null;
    currentPlayerName?: string | null;
    getPlayerColor: (slotIndex: number) => string;
    maxPlayers: number;
}

export function buildWaitingRoomSlotInfo(
    game: PendingGameData | null,
    slotIndex: number,
    options: WaitingRoomSlotInfoOptions
): WaitingRoomSlotInfo {
    const slotInfo = getSlotInfoFromGame(game, slotIndex, {
        currentPlayerId: options.currentPlayerId,
        currentPlayerName: options.currentPlayerName,
        getPlayerColor: options.getPlayerColor,
        maxPlayers: options.maxPlayers
    });

    return {
        ...slotInfo,
        name: slotInfo.type === 'open' ? 'Waiting...' : slotInfo.name,
        color: slotInfo.color ?? options.getPlayerColor(slotIndex)
    };
}
