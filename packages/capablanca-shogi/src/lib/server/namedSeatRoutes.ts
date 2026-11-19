import {
    createNamedSeatPartyRouteKit,
    namedSeatPlayerFromColors
} from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, Player_ } from '#lib/game/types.js';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player_ {
    const newPlayer = namedSeatPlayerFromColors(PLAYER_COLORS, joinSlot, playerName) as Player_;
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    if (game.players.every(p => p.name)) {
        game.status = 'ACTIVE';
        game.lastMoveAt = Date.now();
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
