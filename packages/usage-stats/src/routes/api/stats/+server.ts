import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { UsageStatsService } from '#lib/server/UsageStatsService.js';
import { logger } from 'multiplayer-framework/shared';
import { requirePlatform } from 'multiplayer-framework/server';

const DEFAULT_DAYS = 14;

export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        const daysParam = parseInt(url.searchParams.get('days') || String(DEFAULT_DAYS), 10);
        const days = Number.isFinite(daysParam) && daysParam > 0 ? daysParam : DEFAULT_DAYS;

        const statsService = UsageStatsService.create(requirePlatform(platform));
        const stats = await statsService.getUsageStats(days);

        return json(stats);
    } catch (error) {
        logger.error('Error getting usage stats:', error);
        return json({ error: 'Failed to get usage stats' }, { status: 500 });
    }
};
