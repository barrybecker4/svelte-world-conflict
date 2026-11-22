import {
    createNamedSeatPartyRouteKit,
    namedSeatPlayerFromColors
} from 'multiplayer-framework/server';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, Player } from '#lib/game/types.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { tryActivateWhenFull } from '#lib/game/startFromLobby.js';

function applyJoin(game: GameRecord, playerName: string, joinSlot: number): Player {
    const existing = game.players.find(p => p.slotIndex === joinSlot);
    const base = namedSeatPlayerFromColors(PLAYER_COLORS, joinSlot, playerName) as Player;
    const newPlayer: Player = {
        ...base,
        role: existing?.role ?? (joinSlot === game.masterSlotIndex ? 'master' : 'guesser')
    };
    game.players = game.players.map(p => (p.slotIndex === joinSlot ? newPlayer : p));
    const pendingSlot = game.pendingConfiguration?.playerSlots?.find(s => s.slotIndex === joinSlot);
    if (pendingSlot && pendingSlot.type === 'Open') {
        pendingSlot.type = 'Set';
        pendingSlot.name = playerName;
        delete pendingSlot.reservedFor;
    }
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
