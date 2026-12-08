import { createNamedSeatPartyRouteKit, namedSeatPlayerFromColors } from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import { tryActivateWhenFull } from '#lib/game/startFromLobby.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import type { GameRecord, Player } from '#lib/game/types.js';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const newPlayer = namedSeatPlayerFromColors(PLAYER_COLORS, joinSlot, playerName) as Player;
    game.players = game.players.map(player => (player.slotIndex === joinSlot ? newPlayer : player));
    tryActivateWhenFull(game, Date.now());
    return newPlayer;
}

export const namedSeatRoutes = createNamedSeatPartyRouteKit({
    createStorage: platform => GameStorage.create(platform as App.Platform),
    applyJoin,
    includePlayerEvent: false,
    redactForResponse: (game, joinSlot) => redactGameForSlot(game, joinSlot),
    notifyRosterChange: (game, started) => WebSocketNotifications.notifyLobbyRosterChange(game, started)
});
