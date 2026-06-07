import { getSlotInfoFromGame, type BaseSlotInfo } from './slotUtils';

export function getLobbySlotInfo(
    game: {
        players?: Array<{ slotIndex: number; name: string }>;
        maxPlayers: number;
        pendingConfiguration?: unknown;
    },
    slotIndex: number,
    options: { treatSlot0AsCreator?: boolean } = {}
): BaseSlotInfo & { canJoin: boolean } {
    const { treatSlot0AsCreator = true } = options;
    const base = getSlotInfoFromGame(
        { players: game.players, pendingConfiguration: game.pendingConfiguration },
        slotIndex,
        { maxPlayers: game.maxPlayers }
    );

    if (game.pendingConfiguration) {
        return { ...base, canJoin: base.type === 'open' && base.canJoin !== false };
    }

    const player = game.players?.find((p) => p.slotIndex === slotIndex);
    if (treatSlot0AsCreator && slotIndex === 0 && player?.name) {
        return { ...base, type: 'creator', name: player.name, canJoin: false };
    }
    if (player?.name) {
        return { ...base, type: 'taken', name: player.name, canJoin: false };
    }
    return { ...base, type: 'open', name: 'Join', canJoin: true };
}
