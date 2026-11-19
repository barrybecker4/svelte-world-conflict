import type { GameState } from '#lib/game/types.js';
import { daysBetween } from '#lib/game/utils/dateUtils.js';
import { deserializeDate } from '#lib/game/utils/serializationUtils.js';

/**
 * Monotonic "how far into the save" index for pacing (Bitcoin adoption bursts, wealth anchor ramp).
 * Uses max(calendar offset, tickCount) so headless/unit tests stay correct when ticks advance tickCount but
 * stubs omit calendar motion, while production keeps ticks and calendar in sync from `executeGameSimulationDay`.
 */
export function getEffectiveSimulationPacingDays(
    gameState: Pick<GameState, 'currentDate' | 'config' | 'tickCount'>
): number | undefined {
    const rawStart = gameState.config?.startDate;
    const rawCurrent = gameState.currentDate;
    if (rawStart == null || rawCurrent == null) return undefined;
    const calendarDays = Math.max(0, daysBetween(deserializeDate(rawStart), deserializeDate(rawCurrent)));
    const tickDays = Math.max(0, gameState.tickCount ?? 0);
    return Math.max(calendarDays, tickDays);
}
