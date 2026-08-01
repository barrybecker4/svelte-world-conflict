import type { GameRecord, Player } from './types';
import { normalizeSettings } from './gameOptions';
import { createInitialMatchwiseState } from './logic';
import { activateGameFromLobby, countNamedPlayers } from './startFromLobby';

export function createRematchRecord(source: GameRecord, newGameId: string, now = Date.now()): GameRecord {
    const settings = normalizeSettings(source.matchwise.settings);
    const players: Player[] = source.players.map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI ?? false
    }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex,
        maxPlayers: source.maxPlayers,
        players,
        matchwise: createInitialMatchwiseState(settings),
        createdAt: now,
        lastUpdateAt: now,
        activity: [],
        rematchArrivedSlots: []
    };

    // Solo rematch auto-starts; multiplayer waits until every named seat arrives.
    if (source.maxPlayers === 1 || countNamedPlayers(game) <= 1) {
        activateGameFromLobby(game, now);
    }

    return game;
}

export function isSeatedPlayer(game: GameRecord, slotIndex: number): boolean {
    const player = game.players.find(p => p.slotIndex === slotIndex);
    return !!player?.name.trim();
}

export function namedSeatIndexes(game: GameRecord): number[] {
    return game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
}

/**
 * Record that a seated player opened the rematch lobby.
 * Starts the game when every named seat has arrived.
 */
export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    if (game.status !== 'PENDING') {
        return { started: false, alreadyArrived: true };
    }
    if (!isSeatedPlayer(game, slotIndex)) {
        return { started: false, alreadyArrived: false };
    }

    const arrived = new Set(game.rematchArrivedSlots ?? []);
    const alreadyArrived = arrived.has(slotIndex);
    arrived.add(slotIndex);
    game.rematchArrivedSlots = [...arrived].sort((a, b) => a - b);
    game.lastUpdateAt = now;

    const named = namedSeatIndexes(game);
    if (named.length === 0) {
        return { started: false, alreadyArrived };
    }

    const allArrived = named.every(slot => arrived.has(slot));
    if (!allArrived) {
        return { started: false, alreadyArrived };
    }

    activateGameFromLobby(game, now);
    return { started: true, alreadyArrived };
}
