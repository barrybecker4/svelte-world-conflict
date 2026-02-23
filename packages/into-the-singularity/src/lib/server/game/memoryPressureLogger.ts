/**
 * Diagnostic logging that runs only when heap memory pressure is high.
 * Throttled so it logs at most once per MEMORY_CHECK_INTERVAL_MS.
 * State (macroHistory, eventLog) at cap is expected in long games; we only warn on actual heap usage.
 */

import type { GameState } from '$lib/game/types';
import { logger } from 'multiplayer-framework/shared';
import {
    MAX_MACRO_HISTORY_ENTRIES,
    MAX_EVENT_LOG_SIZE
} from '$lib/game/constants/gameConstants';

const MEMORY_CHECK_INTERVAL_MS = 60_000; // Run at most once per minute
const HEAP_PRESSURE_RATIO = 0.8; // Log when heap used / heap total >= this

let lastCheckTime = 0;

interface MemoryUsage {
    heapUsed: number;
    heapTotal: number;
    rss?: number;
}

function getMemoryUsage(): MemoryUsage | null {
    if (typeof process !== 'undefined' && typeof process.memoryUsage === 'function') {
        const mu = process.memoryUsage();
        return {
            heapUsed: mu.heapUsed,
            heapTotal: mu.heapTotal,
            rss: mu.rss
        };
    }
    return null;
}

/**
 * If heap is near its limit, log a single warning with game state context.
 * Call periodically from the game loop (e.g. when saving/broadcasting); internally throttled.
 */
export function logIfMemoryPressure(state: GameState, gameId: string): void {
    const now = Date.now();
    if (now - lastCheckTime < MEMORY_CHECK_INTERVAL_MS) {
        return;
    }
    lastCheckTime = now;

    const mu = getMemoryUsage();
    const heapPressure =
        mu != null && mu.heapTotal > 0 && mu.heapUsed / mu.heapTotal >= HEAP_PRESSURE_RATIO;
    if (!heapPressure) {
        return;
    }

    const macroHistory = state.macroHistory ?? [];
    const eventLog = state.eventLog ?? [];
    const companiesSize = state.companies?.size ?? 0;

    const parts: string[] = [];
    if (mu) {
        const heapMb = (mu.heapUsed / 1024 / 1024).toFixed(1);
        const totalMb = (mu.heapTotal / 1024 / 1024).toFixed(1);
        const pct = ((mu.heapUsed / mu.heapTotal) * 100).toFixed(0);
        parts.push(`heap ${heapMb}MB / ${totalMb}MB (${pct}%)`);
        if (mu.rss != null) {
            parts.push(`rss ${(mu.rss / 1024 / 1024).toFixed(1)}MB`);
        }
    }
    parts.push(`macroHistory ${macroHistory.length}/${MAX_MACRO_HISTORY_ENTRIES}`);
    parts.push(`eventLog ${eventLog.length}/${MAX_EVENT_LOG_SIZE}`);
    parts.push(`companies ${companiesSize}`);

    logger.warn(
        `[MemoryPressure] game ${gameId}: ${parts.join(', ')}. Consider increasing NODE_OPTIONS=--max-old-space-size or reducing game speed.`
    );
}
