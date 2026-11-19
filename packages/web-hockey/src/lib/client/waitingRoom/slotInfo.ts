import { createPendingSlotInfoBuilder, type ShellPlayerSlotInfo } from 'shared-ui';
import type { PendingGameData } from '#lib/game/entities/gameTypes.js';

export type WaitingRoomSlotInfo = ShellPlayerSlotInfo;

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
    return createPendingSlotInfoBuilder({
        maxPlayers: options.maxPlayers,
        getPlayerColor: options.getPlayerColor
    })(game, slotIndex, {
        currentPlayerId: options.currentPlayerId,
        currentPlayerName: options.currentPlayerName ?? null
    });
}
