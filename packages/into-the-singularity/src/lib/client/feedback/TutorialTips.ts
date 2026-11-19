import { hasInstructionBeenShown, markInstructionAsShown } from '#lib/client/stores/clientStorage.js';

export interface TutorialTipData {
    id: string;
    text: string;
}

const INSTRUCTION_KEYS = {
    ALLOCATE_FIRST: 'its_tip_allocate_first',
    DASHBOARD: 'its_tip_dashboard',
    POLICY_VOTE: 'its_tip_policy_vote',
    FIRST_POLICY_VOTE: 'its_tip_first_policy_vote',
    FIRST_BLACK_SWAN: 'its_tip_first_black_swan',
    DEAL_PENDING: 'its_tip_deal_pending',
    RESEARCH: 'its_tip_research',
    MARKETS: 'its_tip_markets'
} as const;

const INSTRUCTIONS: Record<string, string> = {
    [INSTRUCTION_KEYS.ALLOCATE_FIRST]:
        'Set your weekly budget on the Allocate page: R&D, workforce, operations, engineering, and manufacturing.',
    [INSTRUCTION_KEYS.DASHBOARD]: 'Use the Dashboard to track your company and the race to the Singularity.',
    [INSTRUCTION_KEYS.POLICY_VOTE]:
        'You have a policy vote – use the "Policy Decision Pending" button or banner to vote.',
    [INSTRUCTION_KEYS.FIRST_POLICY_VOTE]:
        'This is your first policy vote – your choice affects regulations and the economy.',
    [INSTRUCTION_KEYS.FIRST_BLACK_SWAN]: 'A black swan event occurred – check Events and adapt your strategy.',
    [INSTRUCTION_KEYS.DEAL_PENDING]: 'You have a deal proposal – open Deals from the sidebar or banner to respond.',
    [INSTRUCTION_KEYS.RESEARCH]: 'Invest in R&D on the Research page to unlock patents and advance the tech tree.',
    [INSTRUCTION_KEYS.MARKETS]: 'Buy and sell assets on the Markets page to grow and protect your net worth.'
};

export interface TutorialTipsContext {
    isFirstPolicyVote?: boolean;
    hasBlackSwanPending?: boolean;
    isFirstBlackSwan?: boolean;
}

function collectFirstBlackSwanTip(context: TutorialTipsContext | undefined): TutorialTipData[] {
    if (
        context?.hasBlackSwanPending &&
        context?.isFirstBlackSwan &&
        !hasInstructionBeenShown(INSTRUCTION_KEYS.FIRST_BLACK_SWAN)
    ) {
        return [{ id: INSTRUCTION_KEYS.FIRST_BLACK_SWAN, text: INSTRUCTIONS[INSTRUCTION_KEYS.FIRST_BLACK_SWAN] }];
    }
    return [];
}

function collectPolicyVoteAndDealTips(
    hasPolicyVotePending: boolean,
    hasDealPending: boolean,
    context: TutorialTipsContext | undefined
): TutorialTipData[] {
    const tips: TutorialTipData[] = [];
    if (
        hasPolicyVotePending &&
        context?.isFirstPolicyVote &&
        !hasInstructionBeenShown(INSTRUCTION_KEYS.FIRST_POLICY_VOTE)
    ) {
        tips.push({ id: INSTRUCTION_KEYS.FIRST_POLICY_VOTE, text: INSTRUCTIONS[INSTRUCTION_KEYS.FIRST_POLICY_VOTE] });
    }
    if (hasPolicyVotePending && !context?.isFirstPolicyVote && !hasInstructionBeenShown(INSTRUCTION_KEYS.POLICY_VOTE)) {
        tips.push({ id: INSTRUCTION_KEYS.POLICY_VOTE, text: INSTRUCTIONS[INSTRUCTION_KEYS.POLICY_VOTE] });
    }
    if (hasDealPending && !hasInstructionBeenShown(INSTRUCTION_KEYS.DEAL_PENDING)) {
        tips.push({ id: INSTRUCTION_KEYS.DEAL_PENDING, text: INSTRUCTIONS[INSTRUCTION_KEYS.DEAL_PENDING] });
    }
    return tips;
}

function collectPageTip(currentPage: string): TutorialTipData[] {
    switch (currentPage) {
        case 'allocate':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.ALLOCATE_FIRST)) {
                return [{ id: INSTRUCTION_KEYS.ALLOCATE_FIRST, text: INSTRUCTIONS[INSTRUCTION_KEYS.ALLOCATE_FIRST] }];
            }
            break;
        case 'dashboard':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.DASHBOARD)) {
                return [{ id: INSTRUCTION_KEYS.DASHBOARD, text: INSTRUCTIONS[INSTRUCTION_KEYS.DASHBOARD] }];
            }
            break;
        case 'research':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.RESEARCH)) {
                return [{ id: INSTRUCTION_KEYS.RESEARCH, text: INSTRUCTIONS[INSTRUCTION_KEYS.RESEARCH] }];
            }
            break;
        case 'markets':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.MARKETS)) {
                return [{ id: INSTRUCTION_KEYS.MARKETS, text: INSTRUCTIONS[INSTRUCTION_KEYS.MARKETS] }];
            }
            break;
        default:
            break;
    }
    return [];
}

/**
 * Returns contextual tutorial tips for the current game state.
 * Only returns tips that have not been shown before (persisted in client storage).
 * First-crisis tips (first policy vote, first black swan) take priority when context is provided.
 */
export function getTutorialTips(
    currentPage: string,
    hasPolicyVotePending: boolean,
    hasDealPending: boolean,
    context?: TutorialTipsContext
): TutorialTipData[] {
    const blackSwanTips = collectFirstBlackSwanTip(context);
    if (blackSwanTips.length > 0) return blackSwanTips;

    const voteDealTips = collectPolicyVoteAndDealTips(hasPolicyVotePending, hasDealPending, context);
    if (voteDealTips.length > 0) return voteDealTips;

    return collectPageTip(currentPage);
}

export function markTooltipAsShown(tipId: string): void {
    markInstructionAsShown(tipId);
}
