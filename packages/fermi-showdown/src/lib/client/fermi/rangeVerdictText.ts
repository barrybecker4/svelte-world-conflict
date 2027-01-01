import type { Player } from '#lib/game/types.js';

export function rangeVerdictText(
    hits: boolean,
    player: Pick<Player, 'slotIndex' | 'name'>,
    mySlotIndex: number | null
): string {
    const owner = player.slotIndex === mySlotIndex ? 'your' : `${player.name}'s`;
    return `Answer ${hits ? 'hits' : 'misses'} ${owner} range`;
}
