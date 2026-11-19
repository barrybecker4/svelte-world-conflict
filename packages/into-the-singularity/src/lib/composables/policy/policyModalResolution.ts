/**
 * Pure resolution helpers for the policy modal. Extracted from the rune-based composable
 * so the latch / open-close rules can be tested without a Svelte runtime.
 */

import type { Company, GameState, MacroState, PendingPolicyQuestion } from '#lib/game/types.js';
import {
    getFirstUnresolvedPendingPolicyQuestion,
    getPendingPolicyQuestion,
    hasPendingPolicyAwaitingActiveHumanVote
} from './policyBanner';

export interface PolicyModalDisplayInputs {
    macro: MacroState | null;
    gameState: GameState | null;
    company: Company | null;
    playerId: string | null;
    humanPlayerIds: Set<string>;
}

/**
 * Returns the question this player is required to vote on (or null when their
 * vote is already in / their company is inactive).
 */
export function resolvePendingPolicyQuestion(input: PolicyModalDisplayInputs): PendingPolicyQuestion | null {
    const { macro, company, playerId } = input;
    if (!macro || !playerId || company?.status !== 'active') return null;
    return getPendingPolicyQuestion(macro, playerId, true);
}

/**
 * Banner / modal target with the standard fall-through:
 *  1. If this player must vote, that row.
 *  2. Else, while some active human still owes a vote, the first unresolved row.
 *  3. Otherwise null.
 */
export function resolveDisplayPolicyQuestion(input: PolicyModalDisplayInputs): PendingPolicyQuestion | null {
    const direct = resolvePendingPolicyQuestion(input);
    if (direct) return direct;
    const { macro, gameState, humanPlayerIds, playerId, company } = input;
    if (!hasPendingPolicyAwaitingActiveHumanVote(macro, gameState, humanPlayerIds)) {
        return null;
    }
    return getFirstUnresolvedPendingPolicyQuestion(macro, playerId, company?.status === 'active');
}

/**
 * What the modal renders. While a vote is in flight we latch the in-flight row so a
 * tick that replaces macro state mid-request does not unmount the dialog.
 */
export function resolveModalDisplayQuestion(args: {
    voteInFlight: boolean;
    latchedQuestion: PendingPolicyQuestion | null;
    displayQuestion: PendingPolicyQuestion | null;
}): PendingPolicyQuestion | null {
    if (args.voteInFlight && args.latchedQuestion) return args.latchedQuestion;
    return args.displayQuestion;
}
