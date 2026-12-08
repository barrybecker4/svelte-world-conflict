import type { GameRecord } from './types';
import { activateCoopGame } from './logic';

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(player => player.name.trim().length > 0);
}

export function hasOpenSeats(game: GameRecord): boolean {
    return game.players.some(player => !player.name.trim());
}

export function canStartAnyway(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    if (!hasOpenSeats(game)) return false;
    const host = game.players.find(player => player.slotIndex === (game.hostSlotIndex ?? 0));
    return Boolean(host?.name.trim());
}

export function fillEmptySeatsWithAi(game: GameRecord): void {
    game.players = game.players.map(player => {
        if (player.name.trim()) return player;
        return {
            ...player,
            name: `AI-${player.slotIndex}`,
            isAI: true
        };
    });
}

export function tryActivateWhenFull(game: GameRecord, now: number): boolean {
    if (!canHostStart(game)) return false;
    const next = activateCoopGame(game, now);
    Object.assign(game, next);
    return true;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    if (hasOpenSeats(game)) {
        fillEmptySeatsWithAi(game);
    }
    const next = activateCoopGame(game, now);
    Object.assign(game, next);
    delete game.rematchArrivedSlots;
}
