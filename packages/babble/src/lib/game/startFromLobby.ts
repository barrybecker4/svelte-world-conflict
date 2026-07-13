import { dealOpeningRacks } from './tiles';
import type { GameRecord } from './types';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0);
}

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) >= 1;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    const slots = game.players.filter(p => p.name.trim()).map(p => p.slotIndex);
    const { racks, bag } = dealOpeningRacks(slots, game.babble.bag);
    game.babble.racks = racks;
    game.babble.bag = bag;
    for (const s of slots) {
        game.babble.scores[String(s)] = 0;
    }
    game.babble.currentPlayerSlot = slots[0] ?? 0;
    game.babble.consecutivePasses = 0;
    game.babble.passedSinceLastPlay = [];
    game.babble.winners = null;

    if (game.babble.playMode === 'turn' && game.babble.turnSeconds != null) {
        game.babble.turnEndsAt = now + game.babble.turnSeconds * 1000;
    } else {
        game.babble.turnEndsAt = null;
    }

    game.lastUpdateAt = now;
}
