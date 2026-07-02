import type { GameRecord } from '$lib/game/types';
import { secsUntilPhaseEnd } from '$lib/game/timer';
import type { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/GameApiClient';

type ClientStorage = ReturnType<typeof createClientStorage>;

export function saveBogglePlayerSession(
    storage: ClientStorage,
    gameId: string,
    player: { slotIndex: number; name: string }
): void {
    storage.saveGameCreator(gameId, {
        playerId: String(player.slotIndex),
        playerSlotIndex: player.slotIndex,
        playerName: player.name
    });
}

export async function joinBoggleGame(storage: ClientStorage, gameId: string, playerName: string) {
    const trimmedId = gameId.trim();
    const result = await GameApiClient.joinGame(trimmedId, playerName);
    saveBogglePlayerSession(storage, trimmedId, result.player);
    return result;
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
