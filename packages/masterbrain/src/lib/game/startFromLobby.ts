import type { GameRecord } from './types';
import { createInitialMasterbrain, guesserSlots, lockRandomSecret } from './logic';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0);
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    const gSlots = guesserSlots(game.players);
    const opts = game.masterbrain?.options;
    game.masterbrain = createInitialMasterbrain(opts, gSlots);

    const master = game.players.find(p => p.slotIndex === game.masterSlotIndex);
    if (master?.isAI) {
        game.masterbrain = lockRandomSecret(game.masterbrain, now);
    }
}
