import { joinNamedSeatGame, saveNamedSeatPlayerSession } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';
import { secsUntilPhaseEnd } from '#lib/game/timer.js';
import type { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/GameApiClient.js';

type ClientStorage = ReturnType<typeof createClientStorage>;

export const saveBogglePlayerSession = saveNamedSeatPlayerSession;

export async function joinBoggleGame(storage: ClientStorage, gameId: string, playerName: string) {
    return joinNamedSeatGame((id, name) => GameApiClient.joinGame(id, name), storage, gameId, playerName);
}

const WORD_ENTRY_CLOSED_ERRORS = new Set(['Game not found', 'Time is up', 'Word entry is closed']);

export function isWordEntryClosedError(message: string): boolean {
    return WORD_ENTRY_CLOSED_ERRORS.has(message);
}

export function canSubmitWords(game: GameRecord, mySlotIndex: number | null, now = Date.now()): boolean {
    return (
        game.status === 'ACTIVE' &&
        game.boggle.phase === 'PLAYING' &&
        secsUntilPhaseEnd(game.boggle.phaseEndsAt, now) > 0 &&
        mySlotIndex !== null
    );
}
