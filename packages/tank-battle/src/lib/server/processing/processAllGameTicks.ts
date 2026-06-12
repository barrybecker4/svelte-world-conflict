import { GameStorage } from '$lib/server/storage/GameStorage';
import { processGameTickForGame } from './processGameTickForGame';

export async function processAllGameTicks(platform: App.Platform): Promise<{
    processed: number;
    updated: number;
}> {
    const gameStorage = GameStorage.create(platform);
    const activeGames = await gameStorage.getActiveGames();
    const now = Date.now();
    let processed = 0;
    let updated = 0;

    for (const gameRecord of activeGames) {
        processed++;
        const result = await processGameTickForGame(gameRecord.gameId, gameStorage, now);
        if (result.updated) {
            updated++;
        }
    }

    return { processed, updated };
}
