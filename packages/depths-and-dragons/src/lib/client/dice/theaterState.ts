import { activeThreadIdForSlot, MAIN_THREAD_ID } from '@dnd/game-core/party/partyLayout';
import { theaterRoundForThread } from '@dnd/game-core/dice/theaterRolls';
import type { CharacterSheet } from '@dnd/game-core/types';
import type { GameRecord, TheaterRollBatch, TheaterRollEntry } from '@dnd/game-core/types';

export const REVEAL_STAGGER_MS = 120;
export const MAX_THEATER_BATCHES_CLIENT = 12;

export function threadIdForPlayer(game: GameRecord, playerSlot: number): string {
    if (game.dnd.party) {
        return activeThreadIdForSlot(game.dnd.party, playerSlot);
    }
    return MAIN_THREAD_ID;
}

export function batchesForPlayerThread(
    game: GameRecord,
    playerSlot: number
): TheaterRollBatch[] {
    const theater = game.dnd.rollTheater;
    if (!theater?.batches.length) return [];
    const threadId = threadIdForPlayer(game, playerSlot);
    return theater.batches.filter((b) => b.threadId === threadId);
}

export function mergeRollBatch(
    existing: TheaterRollBatch[],
    batch: TheaterRollBatch,
    maxBatches = MAX_THEATER_BATCHES_CLIENT
): TheaterRollBatch[] {
    const withoutDup = existing.filter((b) => b.t !== batch.t);
    const next = [...withoutDup, batch];
    if (next.length > maxBatches) return next.slice(-maxBatches);
    return next;
}

export function syncBatchesFromGame(
    existing: TheaterRollBatch[],
    game: GameRecord,
    playerSlot: number
): TheaterRollBatch[] {
    const fromGame = batchesForPlayerThread(game, playerSlot);
    if (fromGame.length === 0) return existing;
    const byT = new Map<number, TheaterRollBatch>();
    for (const b of existing) byT.set(b.t, b);
    for (const b of fromGame) byT.set(b.t, b);
    const merged = [...byT.values()].sort((a, b) => a.t - b.t);
    if (merged.length > MAX_THEATER_BATCHES_CLIENT) {
        return merged.slice(-MAX_THEATER_BATCHES_CLIENT);
    }
    return merged;
}

export function latestBatch(batches: TheaterRollBatch[]): TheaterRollBatch | null {
    if (batches.length === 0) return null;
    return batches[batches.length - 1] ?? null;
}

export function visibleEntryCountForBatch(
    batch: TheaterRollBatch | null,
    revealCount: number,
    animate: boolean
): number {
    if (!batch) return 0;
    if (!animate) return batch.entries.length;
    return Math.min(revealCount, batch.entries.length);
}

export function roundNumberForBatch(
    batches: TheaterRollBatch[],
    batch: TheaterRollBatch | null,
    game?: GameRecord,
    playerSlot?: number
): number {
    if (game && playerSlot != null) {
        const threadId = threadIdForPlayer(game, playerSlot);
        const fromGame = theaterRoundForThread(game.dnd.rollTheater, threadId);
        if (fromGame > 0) return fromGame;
    }
    if (!batch) return 0;
    if (batch.round != null && batch.round > 0) return batch.round;
    const sorted = [...batches].sort((a, b) => a.t - b.t);
    const idx = sorted.findIndex((b) => b.t === batch.t);
    return idx >= 0 ? idx + 1 : sorted.length;
}

export function isPlayerTheaterEntry(
    entry: TheaterRollEntry,
    sheets: Record<string, CharacterSheet>
): boolean {
    return Boolean(entry.actorSheetId && sheets[entry.actorSheetId]);
}

export function partitionTheaterEntries(
    entries: TheaterRollEntry[],
    sheets: Record<string, CharacterSheet>
): { player: TheaterRollEntry[]; opponent: TheaterRollEntry[] } {
    const player: TheaterRollEntry[] = [];
    const opponent: TheaterRollEntry[] = [];
    for (const e of entries) {
        (isPlayerTheaterEntry(e, sheets) ? player : opponent).push(e);
    }
    return { player, opponent };
}
