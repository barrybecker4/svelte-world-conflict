// Proposal and negotiation type definitions

import type { PlayerId } from './core';

export type ProposalType =
    | 'acquisition'
    | 'stake_purchase'
    | 'alliance'
    | 'joint_venture'
    | 'trade'
    | 'patent_license'
    | 'cross_license'
    | 'business_unit_sale';

export interface TradeItem {
    type: 'cash' | 'bitcoin' | 'shares' | 'asset';
    amount: number;
    assetName?: string; // For asset type
    playerId?: string; // For shares type
}

export interface ProposalTerms {
    // For acquisitions
    acquisitionPrice?: number;
    stockVsCash?: number;                  // 0 = all cash, 1 = all stock

    // For stake purchases
    sharesRequested?: number;
    pricePerShare?: number;

    // For alliances
    allianceDuration?: number;             // In game-days
    sharedResearch?: boolean;
    nonAggression?: boolean;
    tradeBenefits?: boolean;

    // For joint ventures
    contributionSplit?: [number, number];  // [fromPlayer, toPlayer]
    revenueSplit?: [number, number];

    // For trades
    offering?: TradeItem[];
    requesting?: TradeItem[];

    // For patent_license / cross_license
    licensesFromInitiator?: string[];
    licensesFromRecipient?: string[];
    licenseFee?: number;
    crossLicense?: boolean;

    // For business_unit_sale
    revenueSharePercent?: number;
    workforceSharePercent?: number;
    businessUnitPrice?: number;
}

export interface Proposal {
    id: string;
    fromPlayerId: string;
    toPlayerId: string;
    type: ProposalType;
    terms: ProposalTerms;
    status: 'pending' | 'accepted' | 'declined' | 'countered' | 'expired';
    createdAt: Date;
    expiresAt: Date;                       // 7 game-days to respond
}

export interface Alliance {
    id: string;
    members: string[];                     // Company IDs
    createdAt: Date;
    expiresAt: Date | null;                // null = indefinite
    sharedResearch: boolean;
    nonAggression: boolean;
    tradeBenefits: boolean;
}
