/**
 * Normalize the runtime macro policy shape so simulation code never has to defensively
 * check whether `policyDecisions`, `policyOutcomeLedger`, or `pendingPolicyQuestions` exist.
 *
 * Older saves (pre-policy feature) and a few hand-built test fixtures construct `MacroState`
 * without these fields. Calling this once at boot — from `GameLoop`'s constructor and from the
 * fast-path branch of `deserializeGameState` — keeps the rest of the loop free of `??` / `if`
 * guards on these structures.
 */

import type { MacroState } from '#lib/game/types.js';

export function normalizeMacroPolicyShape(macro: MacroState | null | undefined): void {
    if (!macro) return;
    if (!macro.policyDecisions) {
        macro.policyDecisions = new Map();
    }
    if (!macro.policyOutcomeLedger) {
        macro.policyOutcomeLedger = new Map();
    }
    if (!macro.pendingPolicyQuestions) {
        macro.pendingPolicyQuestions = [];
    }
}
