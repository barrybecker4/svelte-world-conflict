import type { RequestHandler } from './$types';
import { createAdminStatsHandler } from 'multiplayer-framework/server';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';

const STATS_FIX_VERSION = '2026-12-21-v1';

export const GET: RequestHandler = createAdminStatsHandler({
    statsFixVersion: STATS_FIX_VERSION,
    createStatsService: platform => GameStatsService.create(platform as App.Platform)
});
