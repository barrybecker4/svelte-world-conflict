import type { LobbyGameSummary } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/server/storage/types.js';

function maxPlayersFromConfiguredSlots(
    playerSlots: Array<{ slotIndex: number; type: string }> | undefined
): number | undefined {
    if (!playerSlots?.length) return undefined;
    const enabled = playerSlots.filter(s => s.type !== 'Disabled');
    if (enabled.length === 0) return undefined;
    return Math.max(...enabled.map(s => s.slotIndex)) + 1;
}

export function gameRecordToLobbySummary(game: GameRecord): LobbyGameSummary {
    const configuredMax = maxPlayersFromConfiguredSlots(game.pendingConfiguration?.playerSlots);
    return {
        gameId: game.gameId,
        status: game.status,
        playerCount: game.players.length,
        maxPlayers: configuredMax ?? game.players.length,
        createdAt: game.createdAt,
        players: game.players.map(p => ({ slotIndex: p.slotIndex, name: p.name })),
        pendingConfiguration: game.pendingConfiguration,
        roomCode: game.roomCode
    };
}
