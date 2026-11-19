/**
 * Thin server wrappers around the pure simulation kernel (`lib/game/simulation/advanceSimulation`).
 * See docs/adr/0009-singularity-action-sync.md for the Phase 5 migration rationale.
 */

export { type AdvanceSimulationResult as AdvanceSimulationTickResult } from '#lib/game/simulation/advanceSimulation.js';

/** Minimum real-time interval between Pages /tick polls so N clients do not advance time ~N× faster. */
export const PAGES_TICK_MIN_INTERVAL_MS = 800;

export interface AdvanceSimulationTickParams {
    // Kept for callers that still reference old shape; see GameRoom.ts
    [key: string]: unknown;
}

export function computePagesTickElapsed(
    now: number,
    lastTickAt: number | null | undefined
): {
    effectiveElapsedMs: number;
    elapsedSeconds: number;
} {
    const anchor = lastTickAt ?? now - 1000;
    const elapsedMs = Math.max(0, now - anchor);
    const effectiveElapsedMs = lastTickAt != null && elapsedMs < PAGES_TICK_MIN_INTERVAL_MS ? 0 : elapsedMs;
    return { effectiveElapsedMs, elapsedSeconds: effectiveElapsedMs / 1000 };
}

export function shouldSkipPagesTickAfterSimulation(
    effectiveElapsedMs: number,
    result: { daysProcessed: number; policyResolved: boolean; [key: string]: unknown }
): boolean {
    return effectiveElapsedMs === 0 && result.daysProcessed === 0 && !result.policyResolved;
}
