import { joinNamedSeatGame, saveNamedSeatPlayerSession } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';
import type { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';

type ClientStorage = ReturnType<typeof createClientStorage>;

export const saveBabblePlayerSession = saveNamedSeatPlayerSession;
/** @deprecated alias */
export const saveBogglePlayerSession = saveBabblePlayerSession;

export async function joinBabbleGame(storage: ClientStorage, gameId: string, playerName: string) {
    return joinNamedSeatGame((id, name) => GameApiClient.joinGame(id, name), storage, gameId, playerName);
}

export function canAct(game: GameRecord, mySlotIndex: number | null): boolean {
    if (game.status !== 'ACTIVE' || mySlotIndex === null) return false;
    if (game.babble.playMode === 'turn') {
        return game.babble.currentPlayerSlot === mySlotIndex;
    }
    return true;
}
