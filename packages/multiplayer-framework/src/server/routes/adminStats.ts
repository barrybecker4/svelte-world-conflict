import { logger } from '../../shared/platform/logger';
import { jsonResponse } from '../jsonResponse';
import { requirePlatform } from '../platform';

export type AdminStatsServiceLike = {
    getStatsForLastNDays(days: number): Promise<unknown>;
    getDailyStats(date: string): Promise<unknown>;
};

export type CreateAdminStatsHandlerOptions<TPlatform> = {
    statsFixVersion: string;
    appVersion?: string;
    createStatsService: (platform: TPlatform) => AdminStatsServiceLike;
    beforeGet?: (platform: TPlatform) => Promise<void>;
};

type AdminStatsRequest = {
    url: URL;
    platform: unknown;
};

export function createAdminStatsHandler<TPlatform>(options: CreateAdminStatsHandlerOptions<TPlatform>) {
    return async ({ url, platform }: AdminStatsRequest): Promise<Response> => {
        try {
            const validPlatform = requirePlatform(platform as TPlatform | undefined);
            if (options.beforeGet) {
                await options.beforeGet(validPlatform);
            }

            const statsService = options.createStatsService(validPlatform);
            const days = parseInt(url.searchParams.get('days') || '1', 10);

            if (days > 1) {
                const stats = await statsService.getStatsForLastNDays(days);
                return jsonResponse({ stats: stats || [] });
            }

            const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(date);
            const dailyPayload =
                stats && typeof stats === 'object' ? (stats as Record<string, unknown>) : null;

            return jsonResponse({
                ...(options.appVersion ? { version: options.appVersion } : {}),
                statsFixVersion: options.statsFixVersion,
                ...(dailyPayload || { error: 'No stats found for this date', date })
            });
        } catch (error) {
            logger.error('Error getting stats:', error);
            return jsonResponse({ error: 'Failed to get stats', stats: [] }, 500);
        }
    };
}
