/**
 * Bounds A* cost per tickFrame so mass AI attackMove / chase repaths
 * cannot freeze the main thread for multiple seconds.
 *
 * Player commands outside a tick always get a full A* search.
 */

const DEFAULT_BUDGET = 32;

let inTick = false;
let remaining = DEFAULT_BUDGET;
let calls = 0;
let spentMs = 0;
let budgetHits = 0;

export function beginTickPathfindBudget(budget = DEFAULT_BUDGET): void {
    inTick = true;
    remaining = budget;
    calls = 0;
    spentMs = 0;
    budgetHits = 0;
}

export function endTickPathfindBudget(): void {
    inTick = false;
}

export function notePathfindCall(ms: number, usedFullSearch: boolean): void {
    calls += 1;
    spentMs += ms;
    if (!usedFullSearch) budgetHits += 1;
}

/** @returns false when this tick's A* budget is exhausted (use cheap steer instead). */
export function consumePathfindSlot(): boolean {
    if (!inTick) return true;
    if (remaining <= 0) return false;
    remaining -= 1;
    return true;
}

export function getPathfindStats(): {
    calls: number;
    spentMs: number;
    budgetHits: number;
    remaining: number;
    inTick: boolean;
} {
    return { calls, spentMs, budgetHits, remaining, inTick };
}

/** Cheap straight waypoint when the per-tick A* budget is exhausted. */
export function cheapSteerPath(toX: number, toY: number): Array<{ x: number; y: number }> {
    return [{ x: toX, y: toY }];
}
