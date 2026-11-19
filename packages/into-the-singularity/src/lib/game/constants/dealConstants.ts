import type { ProposalType } from '#lib/game/types.js';

export const PROPOSAL_TYPE_LABELS: Record<ProposalType, string> = {
    acquisition: 'Acquisition',
    stake_purchase: 'Stake purchase',
    alliance: 'Alliance',
    trade: 'Trade',
    patent_license: 'Patent license',
    cross_license: 'Cross-license',
    business_unit_sale: 'Business unit sale'
};
