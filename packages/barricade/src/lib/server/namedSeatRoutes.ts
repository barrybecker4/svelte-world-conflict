import { createNamedSeatPartyRouteKit, namedSeatPlayerFromColors } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { armTurnTimer } from '#lib/game/turnTimer.js';
import type { GameRecord, Player } from '#lib/game/types.js';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer = namedSeatPlayerFromColors(PLAYER_COLORS, joinSlot, playerName) as Player;
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    if (game.players.every(p => p.name)) {
        const now = Date.now();
        game.status = 'ACTIVE';
        game.lastMoveAt = now;
        armTurnTimer(game, now);
    }
    return newPlayer;
}

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    includePlayerEvent: false,
    redactForResponse: game => game,
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
