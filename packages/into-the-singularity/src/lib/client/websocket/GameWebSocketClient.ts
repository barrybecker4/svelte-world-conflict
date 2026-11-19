import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage, GameActionMessage, GameSnapshotMessage } from 'multiplayer-framework/shared';
import type { GameStateData, WeeklyBudget, InvestmentOrder, Proposal, ProposalTerms } from '#lib/game/types.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

/** Action-sync message types (ADR 0009) */
export type SingularityGameActionMessage = GameActionMessage<SingularityWireAction>;
export type SingularityGameSnapshotMessage = GameSnapshotMessage<GameStateData>;
export interface BudgetUpdateMessage extends BaseMessage {
    type: 'budget_update';
    budget: WeeklyBudget;
}

export interface InvestmentOrderMessage extends BaseMessage {
    type: 'investment_order';
    order: InvestmentOrder;
}

export interface ProposalMessage extends BaseMessage {
    type: 'proposal';
    proposal: Proposal;
}

export interface ProposalResponseMessage extends BaseMessage {
    type: 'proposal_response';
    proposalId: string;
    response: 'accept' | 'decline' | 'counter';
    counterTerms?: ProposalTerms;
}

export interface TimeVoteMessage extends BaseMessage {
    type: 'time_vote';
    rate: number;
}

export interface ChatMessage extends BaseMessage {
    type: 'chat';
    message: string;
    to?: string; // Optional: direct message to specific player
}

export type IntoTheSingularityMessage =
    | BudgetUpdateMessage
    | InvestmentOrderMessage
    | ProposalMessage
    | ProposalResponseMessage
    | TimeVoteMessage
    | ChatMessage;

export class GameWebSocketClient extends WebSocketClient<GameStateData, IntoTheSingularityMessage> {
    constructor(playerId?: string) {
        super(WEBSOCKET_CONFIG, playerId);
    }
}
