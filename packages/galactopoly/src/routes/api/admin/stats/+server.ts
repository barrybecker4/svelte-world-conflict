import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { logger } from 'multiplayer-framework/shared';
import type { DailyGameStats } from '$lib/server/storage/types';

// Stats fix version - increment this when making stats-related fixes
const STATS_FIX_VERSION = '2025-01-01-v1';

/**
 * GET: Get daily stats for today or a specific date
 * Query params:
 * - date: YYYY-MM-DD format (default: today)
 * - days: Get stats for last N days (default: 1)
 * 
 * Note: This is a minimal implementation that returns empty stats.
 * A full GameStatsService implementation would need to be created to track
 * and aggregate statistics from completed games.
 */
export const GET: RequestHandler = async ({ url, platform }) => {
    try {
        if (!platform) {
            logger.warn('Platform not available for stats endpoint');
            return json({ error: 'Platform not available', stats: [] }, { status: 503 });
        }

        const days = parseInt(url.searchParams.get('days') || '1');
        
        // For now, return empty stats array
        // TODO: Implement GameStatsService to track and aggregate statistics
        const stats: DailyGameStats[] = [];
        
        if (days > 1) {
            // Generate empty stats for the last N days
            const today = new Date();
            for (let i = 0; i < days; i++) {
                const date = new Date(today);
                date.setDate(date.getDate() - i);
                const dateStr = date.toISOString().split('T')[0];
                
                stats.push({
                    date: dateStr,
                    completedGames: 0,
                    incompleteGames: 0,
                    gamesStarted: 0,
                    gamesWithMultipleHumans: 0,
                    totalHumanPlayers: 0,
                    totalAiPlayers: 0,
                    uniquePlayerNames: [],
                    totalDurationMinutes: 0,
                    minDurationMinutes: Infinity,
                    maxDurationMinutes: 0,
                    endReasons: {
                        elimination: 0,
                        timeLimit: 0,
                        resignation: 0
                    },
                    winners: {
                        human: 0,
                        ai: 0,
                        drawn: 0
                    },
                    errors: []
                });
            }
            // Reverse to get oldest to newest
            stats.reverse();
            return json({ stats });
        }
        
        const date = url.searchParams.get('date') || new Date().toISOString().split('T')[0];
        
        // Return as array for consistency with days > 1 case
        const singleDayStats: DailyGameStats = {
            date,
            completedGames: 0,
            incompleteGames: 0,
            gamesStarted: 0,
            gamesWithMultipleHumans: 0,
            totalHumanPlayers: 0,
            totalAiPlayers: 0,
            uniquePlayerNames: [],
            totalDurationMinutes: 0,
            minDurationMinutes: Infinity,
            maxDurationMinutes: 0,
            endReasons: {
                elimination: 0,
                timeLimit: 0,
                resignation: 0
            },
            winners: {
                human: 0,
                ai: 0,
                drawn: 0
            },
            errors: []
        };
        
        return json({ stats: [singleDayStats] });
    } catch (error) {
        logger.error('Error getting stats:', error);
        return json({ error: 'Failed to get stats', stats: [] }, { status: 500 });
    }
};
