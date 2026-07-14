import type { RequestHandler } from './$types';
import { createNamedSeatJoinHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import type { GameRecord, Player } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';
import { redactGameForSlot } from '$lib/game/redact';
import { activateGameFromLobby, isLobbyReadyToStart } from '$lib/game/lobby/startFromLobby';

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
    onSuccess: async ({ game, platform }) => {
        await GameStatsService.create(platform as App.Platform).recordPlayersSeen(game);
    },
    redactForResponse: (game, joinSlot, started) => (started ? redactGameForSlot(game, joinSlot) : game),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
