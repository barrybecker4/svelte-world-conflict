/**
 * One-shot hydration: normalise in-memory game state structures that the simulator assumes are present.
 * Call once when a game state is first loaded into memory (loop registry, batch runner, etc.).
 * Idempotent; safe to call multiple times.
 */

import type { GameState } from '#lib/game/types.js';
import { BLACK_SWAN_EVENTS } from '#lib/game/events/eventCatalog.js';
import { normalizeMacroPolicyShape } from '#lib/game/state/normalizeMacroPolicyShape.js';
import { prunePendingPolicyQuestionsByMacroGate } from '#lib/game/policy/policyQueue.js';
import type { SharePriceBroadcastState } from '#lib/game/simulation/companyDaily.js';

/**
 * Normalise macro/policy shape and inject static event catalog entries if missing.
 * Previously performed in `GameLoop` constructor.
 */
export function hydrateGameState(state: GameState): void {
    normalizeMacroPolicyShape(state.macro);
    prunePendingPolicyQuestionsByMacroGate(state.macro);
    if (state.events.length === 0) {
        state.events = BLACK_SWAN_EVENTS;
    }
}

/**
 * Create a fresh share-price broadcast sidecar seeded from the game state's current share prices.
 * Previously created in `GameLoop` constructor.
 */
export function createSharePriceSidecar(state: GameState): SharePriceBroadcastState {
    const previousSharePriceByCompany = new Map<string, number>();
    for (const company of state.companies.values()) {
        previousSharePriceByCompany.set(company.id, company.sharePrice);
    }
    return {
        previousSharePriceByCompany,
        lastSharePriceWarningDayByCompany: new Map()
    };
}
