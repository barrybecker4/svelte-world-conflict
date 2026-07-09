import type { RequestHandler } from './$types';
import { createAdminStatsHandler } from 'multiplayer-framework/server';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { VERSION } from '$lib/version';

const STATS_FIX_VERSION = '2026-01-21-v1';

export const GET: RequestHandler = createAdminStatsHandler({
    statsFixVersion: STATS_FIX_VERSION,
    appVersion: VERSION,
    createStatsService: platform => GameStatsService.create(platform as App.Platform),
    beforeGet: async platform => {
        const storage = GameStorage.create(platform as App.Platform);
        await storage.cleanupStaleActiveGames();
    }
});
