const WORLD_EVENT_DIALOG_IDS_LIST = [
    'bitcoin_standard_approaching',
    'btc_transition_strategic_commitment',
    'btc_transition_hybrid_dual_anchor',
    'btc_transition_dual_legal_tender',
    'btc_transition_dollar_sunset',
    'btc_transition_final_approach',
    'bitcoin_standard'
] as const;

export const WORLD_EVENT_DIALOG_IDS = WORLD_EVENT_DIALOG_IDS_LIST;

const WORLD_EVENT_DIALOG_IDS_SET = new Set<string>(WORLD_EVENT_DIALOG_IDS_LIST);

export function isWorldEventDialogId(eventId: string): boolean {
    return WORLD_EVENT_DIALOG_IDS_SET.has(eventId);
}
