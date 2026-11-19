import { joinNamedSeatGame, saveNamedSeatPlayerSession } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';
import type { createClientStorage } from 'multiplayer-framework/shared';

type ClientStorage = ReturnType<typeof createClientStorage>;

export const saveMatchwisePlayerSession = saveNamedSeatPlayerSession;

export async function joinMatchwiseGame(storage: ClientStorage, gameId: string, playerName: string) {
    return joinNamedSeatGame((id, name) => GameApiClient.joinGame(id, name), storage, gameId, playerName);
}

export function canClaimMatches(game: { status: string }, mySlotIndex: number | null): boolean {
    return game.status === 'ACTIVE' && mySlotIndex !== null;
}
