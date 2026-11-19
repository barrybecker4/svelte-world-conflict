import type { Player } from '#lib/game/types.js';

export function lobbyCreatorName(players: Player[] | undefined, hostSlotIndex: number): string {
    const hostPlayer = players?.find(p => p.slotIndex === hostSlotIndex);
    if (hostPlayer?.name && !hostPlayer.isAI) return hostPlayer.name;
    return (
        players?.find(p => p.name && !p.isAI)?.name ??
        players?.find(p => p.name)?.name ??
        '—'
    );
}
