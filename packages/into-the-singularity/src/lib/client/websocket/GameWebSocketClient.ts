/**
 * Into the Singularity-specific wrapper around the framework WebSocketClient
 * Provides full type safety for game state and messages
 */
import { WebSocketClient } from 'multiplayer-framework/client';
import type { BaseMessage } from 'multiplayer-framework/shared';
import type { 
    GameStateData, 
    WeeklyBudget, 
    InvestmentOrder, 
    Proposal, 
    ProposalTerms 
} from '$lib/game/types';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

/**
 * Game-specific outgoing message types
 */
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

/**
 * Game WebSocket Client for Into the Singularity
 * Wraps the framework WebSocketClient with game-specific configuration and types
 */
export class GameWebSocketClient extends WebSocketClient<GameStateData, IntoTheSingularityMessage> {
    constructor(playerId?: string) {
        super(WEBSOCKET_CONFIG, playerId);
    }
}
