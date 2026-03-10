import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { VERSION } from '$lib/version';

const STATS_FIX_VERSION = '2026-01-21-v1';

/**
 * GET: Get daily stats for today or a specific date
 * Query params:
 * - date: YYYY-MM-DD format (default: today)
 * - days: Get stats for last N days (default: 1)
 *
 * Opening this endpoint (e.g. when loading the historical stats page) triggers cleanup of
 * abandoned ACTIVE games (no activity for 2h). Those games are recorded as incomplete and
 * their players appear in "Who Played".
 */
export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const storage = GameStorage.create(validPlatform);
        await storage.cleanupStaleActiveGames();

        const statsService = GameStatsService.create(validPlatform);

        const daysParam = url.searchParams.get('days');
        const days = parseInt(daysParam || '1');
        if (days > 1) {
            const stats = await statsService.getStatsForLastNDays(days);
            return json({ stats: stats || [] });
        }

        const dateParam = url.searchParams.get('date');
        const todayIso = new Date().toISOString();
        const dateDefault = todayIso.split('T')[0];
        const date = dateParam || dateDefault;
        const stats = await statsService.getDailyStats(date);

        return json({
            version: VERSION,
            statsFixVersion: STATS_FIX_VERSION,
            ...(stats || { error: 'No stats found for this date', date })
        });
    } catch (error) {
        return handleApiError(error, 'getting stats', { platform });
    }
};
