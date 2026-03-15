import { hasInstructionBeenShown, markInstructionAsShown } from '$lib/client/stores/clientStorage';

export interface TutorialTipData {
    id: string;
    text: string;
}

const INSTRUCTION_KEYS = {
    ALLOCATE_FIRST: 'its_tip_allocate_first',
    DASHBOARD: 'its_tip_dashboard',
    POLICY_VOTE: 'its_tip_policy_vote',
    DEAL_PENDING: 'its_tip_deal_pending',
    RESEARCH: 'its_tip_research',
    MARKETS: 'its_tip_markets'
} as const;

const INSTRUCTIONS: Record<string, string> = {
    [INSTRUCTION_KEYS.ALLOCATE_FIRST]:
        'Set your weekly budget on the Allocate page: R&D, workforce, operations, engineering, and manufacturing.',
    [INSTRUCTION_KEYS.DASHBOARD]: 'Use the Dashboard to track your company and the race to the Singularity.',
    [INSTRUCTION_KEYS.POLICY_VOTE]: 'You have a policy vote – use the "Policy Decision Pending" button or banner to vote.',
    [INSTRUCTION_KEYS.DEAL_PENDING]: 'You have a deal proposal – open Deals from the sidebar or banner to respond.',
    [INSTRUCTION_KEYS.RESEARCH]: 'Invest in R&D on the Research page to unlock patents and advance the tech tree.',
    [INSTRUCTION_KEYS.MARKETS]: 'Buy and sell assets on the Markets page to grow and protect your net worth.'
};

/**
 * Returns contextual tutorial tips for the current game state.
 * Only returns tips that have not been shown before (persisted in client storage).
 */
export function getTutorialTips(
    currentPage: string,
    hasPolicyVotePending: boolean,
    hasDealPending: boolean
): TutorialTipData[] {
    const tips: TutorialTipData[] = [];

    if (hasPolicyVotePending && !hasInstructionBeenShown(INSTRUCTION_KEYS.POLICY_VOTE)) {
        tips.push({ id: INSTRUCTION_KEYS.POLICY_VOTE, text: INSTRUCTIONS[INSTRUCTION_KEYS.POLICY_VOTE] });
    }
    if (hasDealPending && !hasInstructionBeenShown(INSTRUCTION_KEYS.DEAL_PENDING)) {
        tips.push({ id: INSTRUCTION_KEYS.DEAL_PENDING, text: INSTRUCTIONS[INSTRUCTION_KEYS.DEAL_PENDING] });
    }

    if (tips.length > 0) return tips;

    switch (currentPage) {
        case 'allocate':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.ALLOCATE_FIRST)) {
                tips.push({ id: INSTRUCTION_KEYS.ALLOCATE_FIRST, text: INSTRUCTIONS[INSTRUCTION_KEYS.ALLOCATE_FIRST] });
            }
            break;
        case 'dashboard':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.DASHBOARD)) {
                tips.push({ id: INSTRUCTION_KEYS.DASHBOARD, text: INSTRUCTIONS[INSTRUCTION_KEYS.DASHBOARD] });
            }
            break;
        case 'research':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.RESEARCH)) {
                tips.push({ id: INSTRUCTION_KEYS.RESEARCH, text: INSTRUCTIONS[INSTRUCTION_KEYS.RESEARCH] });
            }
            break;
        case 'markets':
            if (!hasInstructionBeenShown(INSTRUCTION_KEYS.MARKETS)) {
                tips.push({ id: INSTRUCTION_KEYS.MARKETS, text: INSTRUCTIONS[INSTRUCTION_KEYS.MARKETS] });
            }
            break;
        default:
            break;
    }

    return tips;
}

export function markTooltipAsShown(tipId: string): void {
    markInstructionAsShown(tipId);
}
