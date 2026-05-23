import type { GameRecord } from '$lib/game/types';
import { characterLabelForSlot } from '$lib/game/player/playerReclaim';

export type SlotDisplayInfo = {
    type: 'disabled' | 'open' | 'creator' | 'taken';
    name: string;
    canJoin: boolean;
    color: string;
    isCurrentPlayer?: boolean;
};

export function getSlotDisplayInfo(
    game: GameRecord | null,
    slotIndex: number,
    playerSlot: number
): SlotDisplayInfo {
    if (!game) {
        return { type: 'disabled', name: '', canJoin: false, color: '#6b7280' };
    }
    const p = game.players.find((x) => x.slotIndex === slotIndex);
    if (!p?.name.trim()) {
        return {
            type: 'open',
            name: 'Empty',
            canJoin: false,
            color: '#10b981',
            isCurrentPlayer: false
        };
    }
    const displayName = characterLabelForSlot(game, slotIndex);
    return {
        type: slotIndex === game.hostSlotIndex ? 'creator' : 'taken',
        name: displayName,
        canJoin: false,
        color: p.color,
        isCurrentPlayer: playerSlot === slotIndex
    };
}
