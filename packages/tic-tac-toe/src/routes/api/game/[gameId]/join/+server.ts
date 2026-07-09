import type { RequestHandler } from './$types';
import { createNamedSeatJoinHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/GameStorage';
import type { GameRecord, Player } from '$lib/game/types';
import { WebSocketNotifications } from '$lib/server/WebSocketNotifier';
import { PLAYER_COLORS } from '$lib/game/constants';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer: Player = {
        slotIndex: joinSlot,
        name: playerName,
        color: PLAYER_COLORS[joinSlot],
        isAI: false
    };
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    if (game.players.every(p => p.name)) {
        game.status = 'ACTIVE';
        game.lastMoveAt = Date.now();
    }
    return newPlayer;
}

export const POST: RequestHandler = createNamedSeatJoinHandler({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    redactForResponse: game => game,
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
