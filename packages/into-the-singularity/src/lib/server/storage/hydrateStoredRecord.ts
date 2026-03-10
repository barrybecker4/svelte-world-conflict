import type { GameRecord, GameState, GameStateData } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';

export function hydrateStoredRecord<R extends { gameState?: unknown; playerSetups?: unknown }>(
    record: R
): GameRecord {
    const rec = record as { gameState?: GameState | GameStateData | null; playerSetups?: Record<number, unknown> | Map<number, unknown> };
    if (rec.gameState) {
        rec.gameState = deserializeGameState(rec.gameState);
    }
    if (
        rec.playerSetups &&
        typeof rec.playerSetups === 'object' &&
        !(rec.playerSetups instanceof Map)
    ) {
        rec.playerSetups = new Map(
            Object.entries(rec.playerSetups).map(([k, v]) => [Number(k), v])
        ) as GameRecord['playerSetups'];
    }
    return record as unknown as GameRecord;
}
