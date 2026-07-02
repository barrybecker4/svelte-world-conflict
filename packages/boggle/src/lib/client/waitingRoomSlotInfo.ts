import type { GameRecord } from '$lib/game/types';

export type WaitingRoomSlotInfo =
    | { type: 'disabled'; name: string; canJoin: false; color: string }
    | {
          type: 'open' | 'creator' | 'taken';
          name: string;
          canJoin: false;
          color: string;
          isCurrentPlayer: boolean;
      };

export function getWaitingRoomSlotInfo(
    game: GameRecord | null,
    slotIndex: number,
    mySlotIndex: number | null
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
        color: player.color,
        isCurrentPlayer: mySlotIndex === slotIndex
    };
}
