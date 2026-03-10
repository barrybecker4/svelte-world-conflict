/**
 * Player event route handlers: reconnect (clear away) and disconnect (remove or mark away).
 */

import { json } from '@sveltejs/kit';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { saveGameWithConflictHandling } from '$lib/server/api-utils';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifications';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import type { GameRecord } from '$lib/game/types';

export async function handleReconnect(
    platform: App.Platform,
    gameId: string,
    playerId: string
): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        return json({ success: true, message: 'Game not found (ignored)' });
    }

    const gameState = deserializeGameState(game.gameState);
    const macro = gameState.macro;
    if (!macro?.awayPlayerId || macro.awayPlayerId !== playerId) {
        return json({ success: true, message: 'Reconnect acknowledged (no away state for this player)' });
    }

    clearAwayState(macro);
    game.gameState = gameState;

    const expectedLastUpdateAt = game.lastUpdateAt || 0;
    const conflictResponse = await saveGameWithConflictHandling(storage, game, expectedLastUpdateAt);
    if (conflictResponse) {
        return conflictResponse;
    }

    const notifyPromise = WebSocketNotifications.gameUpdate(game);
    notifyPromise.catch(() => {});
    return json({ success: true, message: 'Reconnect processed; away state cleared' });
}

function clearAwayState(macro: {
    awayPlayerId?: string | null;
    awayPlayerName?: string | null;
    awaySince?: number;
    bootVotes?: Set<string>;
}): void {
    macro.awayPlayerId = null;
    macro.awayPlayerName = null;
    macro.awaySince = undefined;
    macro.bootVotes = new Set();
}

export async function handleDisconnect(
    platform: App.Platform,
    gameId: string,
    playerId: string
): Promise<Response> {
    const storage = GameStorage.create(platform);
    const game = await storage.getGame(gameId);
    if (!game) {
        return json({ success: true, message: 'Game not found (ignored)' });
    }

    if (game.status === 'PENDING') {
        return await handlePendingDisconnect(storage, game, gameId, playerId);
    }

    if (game.status !== 'ACTIVE' || !game.gameState) {
        return json({ success: true, message: 'Disconnect ignored (game not active or no state)' });
    }

    return await markActivePlayerAway(storage, game, playerId);
}

async function handlePendingDisconnect(
    _storage: GameStorage,
    _game: GameRecord,
    _gameId: string,
    _playerId: string
): Promise<Response> {
    // Do NOT remove players or delete on WebSocket disconnect for PENDING games.
    // Disconnect is often transient (tab hidden, network blip). Creator switching tabs
    // to open a joiner would trigger disconnect and incorrectly delete the game.
    // Only explicit Leave (POST /leave) should remove players or delete.
    return json({ success: true, message: 'Disconnect acknowledged (pending game unchanged)' });
}

async function markActivePlayerAway(
    storage: GameStorage,
    game: GameRecord,
    playerId: string
): Promise<Response> {
    const gameState = deserializeGameState(game.gameState!);
    const player = game.players.find(p => p.playerId === playerId);
    const playerName = player?.name ?? 'A player';

    gameState.timeControl.setPlayerVote(playerId, 0);
    const macro = gameState.macro;
    macro.awayPlayerId = playerId;
    macro.awayPlayerName = playerName;
    macro.awaySince = Date.now();
    macro.bootVotes = new Set<string>();

    setCompanyTimeVoteZero(gameState, playerId);
    game.gameState = gameState;

    const expectedLastUpdateAt = game.lastUpdateAt || 0;
    const conflictResponse = await saveGameWithConflictHandling(storage, game, expectedLastUpdateAt);
    if (conflictResponse) {
        return conflictResponse;
    }

    const notifyPromise = WebSocketNotifications.gameUpdate(game);
    notifyPromise.catch(() => {});

    return json({
        success: true,
        message: 'Player marked away; time stopped. Others can vote to boot.',
        awayPlayerId: playerId,
        awayPlayerName: playerName
    });
}

function setCompanyTimeVoteZero(gameState: { companies: Map<string, { founderId: string; timeVote?: number }> }, playerId: string): void {
    const companies = gameState.companies;
    for (const company of companies.values()) {
        if (company.founderId === playerId) {
            company.timeVote = 0;
            break;
        }
    }
}
