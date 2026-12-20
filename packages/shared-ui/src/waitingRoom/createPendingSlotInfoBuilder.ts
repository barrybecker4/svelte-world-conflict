import { getSlotInfoFromGame } from '../utils/slotUtils';
import type { PendingGameLike, ShellPlayerSlotInfo, WaitingRoomSlotBuilder, WaitingRoomSlotContext } from './types';

/**
 * Shared slot-info builder for arena PENDING waiting rooms.
 * Wraps getSlotInfoFromGame and guarantees a color for PlayerSlotCard.
 */
export function createPendingSlotInfoBuilder(opts: {
    maxPlayers: number;
    getPlayerColor: (slotIndex: number) => string;
}): WaitingRoomSlotBuilder<PendingGameLike> {
    return (game: PendingGameLike | null, slotIndex: number, ctx: WaitingRoomSlotContext): ShellPlayerSlotInfo => {
        const slotInfo = getSlotInfoFromGame(game, slotIndex, {
            currentPlayerId: ctx.currentPlayerId,
            currentPlayerName: ctx.currentPlayerName,
            getPlayerColor: opts.getPlayerColor,
            maxPlayers: opts.maxPlayers
        });

        const hostSlot = game?.hostSlotIndex ?? game?.pendingConfiguration?.hostSlotIndex;
        return {
            ...slotInfo,
            color: slotInfo.color ?? opts.getPlayerColor(slotIndex),
            isHost: hostSlot !== undefined ? hostSlot === slotIndex : slotInfo.type === 'creator' || slotInfo.isHost
        };
    };
}
