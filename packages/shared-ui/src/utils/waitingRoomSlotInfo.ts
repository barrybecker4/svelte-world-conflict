import { isCurrentPlayerForSlot } from 'multiplayer-framework/shared';

export type WaitingRoomSlotInfo =
    | { type: 'disabled'; name: string; canJoin: false; color: string }
    | {
          type: 'open' | 'creator' | 'taken';
          name: string;
          canJoin: false;
          color: string;
          isCurrentPlayer: boolean;
      };

export type WaitingRoomPlayer = {
    slotIndex: number;
    name?: string | null;
    color?: string;
};

export function getWaitingRoomSlotInfo(
    game: { players: WaitingRoomPlayer[] } | null,
    slotIndex: number,
    mySlotIndex: number | null,
    myPlayerName?: string | null
): WaitingRoomSlotInfo {
    if (!game) {
        return { type: 'disabled', name: '', canJoin: false, color: '#6b7280' };
    }
    const player = game.players.find(p => p.slotIndex === slotIndex);
    if (!player?.name) {
        return {
            type: 'open',
            name: 'Empty',
            canJoin: false,
            color: '#10b981',
            isCurrentPlayer: false
        };
    }
    return {
        type: slotIndex === 0 ? 'creator' : 'taken',
        name: player.name,
        canJoin: false,
        color: player.color ?? '#6b7280',
        isCurrentPlayer: isCurrentPlayerForSlot({
            slotIndex,
            slotPlayerName: player.name,
            currentPlayerName: myPlayerName,
            currentPlayerId: mySlotIndex
        })
    };
}
