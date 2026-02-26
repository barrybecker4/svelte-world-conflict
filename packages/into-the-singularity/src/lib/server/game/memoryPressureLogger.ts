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
        const usage = process.memoryUsage();
        return {
            heapUsed: usage.heapUsed,
            heapTotal: usage.heapTotal,
            rss: usage.rss
        };
    }
    return null;
}

function shouldSkipMemoryCheck(now: number): boolean {
    return now - lastCheckTime < MEMORY_CHECK_INTERVAL_MS;
}

function hasHeapPressure(memoryUsage: MemoryUsage | null): boolean {
    if (memoryUsage == null || memoryUsage.heapTotal <= 0) {
        return false;
    }
    const ratio = memoryUsage.heapUsed / memoryUsage.heapTotal;
    return ratio >= HEAP_PRESSURE_RATIO;
}

function buildMemoryPressureParts(
    memoryUsage: MemoryUsage | null,
    state: GameState,
    gameId: string
): string[] {
    const macroHistory = state.macroHistory ?? [];
    const eventLog = state.eventLog ?? [];
    const companies = state.companies;
    const companiesSize = companies?.size ?? 0;

    const parts: string[] = [];
    if (memoryUsage != null) {
        const heapUsedMb = memoryUsage.heapUsed / 1024 / 1024;
        const heapTotalMb = memoryUsage.heapTotal / 1024 / 1024;
        const percentage = (memoryUsage.heapUsed / memoryUsage.heapTotal) * 100;
        parts.push(`heap ${heapUsedMb.toFixed(1)}MB / ${heapTotalMb.toFixed(1)}MB (${percentage.toFixed(0)}%)`);
        if (memoryUsage.rss != null) {
            const rssMb = memoryUsage.rss / 1024 / 1024;
            parts.push(`rss ${rssMb.toFixed(1)}MB`);
        }
    }
    parts.push(`macroHistory ${macroHistory.length}/${MAX_MACRO_HISTORY_ENTRIES}`);
    parts.push(`eventLog ${eventLog.length}/${MAX_EVENT_LOG_SIZE}`);
    parts.push(`companies ${companiesSize}`);

    return parts;
}

/**
 * If heap is near its limit, log a single warning with game state context.
 * Call periodically from the game loop (e.g. when saving/broadcasting); internally throttled.
 */
export function logIfMemoryPressure(state: GameState, gameId: string): void {
    const now = Date.now();
    if (shouldSkipMemoryCheck(now)) return;
    lastCheckTime = now;

    const memoryUsage = getMemoryUsage();
    if (!hasHeapPressure(memoryUsage)) return;

    const parts = buildMemoryPressureParts(memoryUsage, state, gameId);
    const message = `[MemoryPressure] game ${gameId}: ${parts.join(', ')}. Consider increasing NODE_OPTIONS=--max-old-space-size or reducing game speed.`;
    logger.warn(message);
}
