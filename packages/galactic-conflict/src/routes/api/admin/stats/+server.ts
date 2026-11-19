import type { RequestHandler } from './$types';
import { createAdminStatsHandler } from 'multiplayer-framework/server';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { VERSION } from '#lib/version.js';

const STATS_FIX_VERSION = '2025-01-01-v1';

export const GET: RequestHandler = createAdminStatsHandler({
    statsFixVersion: STATS_FIX_VERSION,
    appVersion: VERSION,
    createStatsService: platform => GameStatsService.create(platform as App.Platform)
});
