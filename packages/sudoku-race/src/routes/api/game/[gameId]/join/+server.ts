import type { RequestHandler } from './$types';
import { createNamedSeatJoinHandler, findPlayerSlotByName } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import type { GameRecord, Player } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { redactGameForApi } from '$lib/game/redact';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/startFromLobby';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer: Player = {
        slotIndex: joinSlot,
        name: playerName,
        color: PLAYER_COLORS[joinSlot] ?? PLAYER_COLORS[0]!,
        isAI: false
    };
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    if (isLobbyReadyToStart(game)) {
        activateGameFromLobby(game, Date.now());
    }
    return newPlayer;
}

export const POST: RequestHandler = createNamedSeatJoinHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    maxAttempts: 10,
    allowRejoinOnActive: (game, playerName) => {
        const existingSlot = findPlayerSlotByName(game.players, playerName);
        if (existingSlot === null) return null;
        const joinedPlayer = game.players.find(p => p.slotIndex === existingSlot && p.name === playerName);
        if (!joinedPlayer) return null;
        return { player: joinedPlayer, joinSlot: existingSlot };
    },
    onSuccess: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordPlayersSeen(game);
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForApi(game, joinSlot) : game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
