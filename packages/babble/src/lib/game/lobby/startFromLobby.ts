import { dealOpeningRacks } from '../board/tiles';
import type { GameRecord } from '../types';
import { armTurnTimer, namedSlots } from '../play/turn';

export function countNamedPlayers(game: GameRecord): number {
    return namedSlots(game).length;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0);
}

/** Host may start with at least one named seat (empty seats stay out of play). */
export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) >= 1;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    const slots = namedSlots(game);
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
    game.babble.endSummary = null;
    armTurnTimer(game, now);
    game.lastUpdateAt = now;
}
