import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { handleApiError, requirePlatform } from '$lib/server/api-utils';
import { GameStatsService } from '$lib/server/storage/GameStatsService';
import { VERSION } from '$lib/version';

const STATS_FIX_VERSION = '2026-01-21-v1';

/**
 * GET: Get daily stats for today or a specific date
 * Query params:
 * - date: YYYY-MM-DD format (default: today)
 * - days: Get stats for last N days (default: 1)
 */
export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        const validPlatform = requirePlatform(platform);
        const statsService = GameStatsService.create(validPlatform);

        const days = parseInt(url.searchParams.get('days') || '1');
        if (days > 1) {
            const stats = await statsService.getStatsForLastNDays(days);
            return json({ stats: stats || [] });
        }

        const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];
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
