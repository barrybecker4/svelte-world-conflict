import type { ProposalTerms, ProposalType, Company } from '#lib/game/types.js';
import type { SerializedGameEvent } from '#lib/game/types/events/gameEvent.js';
import type { MacroHistorySnapshot } from '#lib/game/types/macro/state.js';
import type { GameStateData, PolicyDecision } from '#lib/game/types.js';

/** Slim per-company fields the HUD and ranking need each tick. */
export type CompanyFinancialSync = {
    id: string;
    name: string;
    founderId: string;
    status: Company['status'];
    cash: number;
    netWorth: number;
    valuation: number;
    sharePrice: number;
    totalDebt: number;
    valuationAtStartOfYear: number;
    industry: Company['industry'];
    isAI?: boolean;
};

/** Macro fields needed for policy gates and currency display between full snapshots. */
export type MacroTickSync = {
    fiatConfidence: number;
    monetaryStandard: NonNullable<GameStateData['macro']>['monetaryStandard'];
};

// ─── Player action variants ───────────────────────────────────────────────────

export type SingularityPlayerAction =
    | { type: 'budget_update'; playerId: string; data: unknown }
    | { type: 'rd_focus'; playerId: string; data: unknown }
    | { type: 'time_vote'; playerId: string; data: { rate: number } }
    | { type: 'investment_order'; playerId: string; data: unknown }
    | { type: 'asset_trade'; playerId: string; data: unknown }
    | { type: 'recurring_asset_buy_cancel'; playerId: string; data: unknown }
    | { type: 'declare_bankruptcy'; playerId: string; data?: unknown }
    | { type: 'policy_vote'; playerId: string; data: unknown }
    | { type: 'boot_vote'; playerId: string; data?: unknown }
    | { type: 'stock_buyback'; playerId: string; data: unknown }
    | { type: 'loan_originate'; playerId: string; data: unknown }
    | { type: 'loan_payoff'; playerId: string; data: unknown }
    | { type: 'dividend_rate_update'; playerId: string; data: unknown };

export type SingularityProposalAction =
    | {
          type: 'proposal_create';
          playerId: string;
          fromCompanyId: string;
          toCompanyId: string;
          proposalType: ProposalType;
          terms: ProposalTerms;
      }
    | {
          type: 'proposal_respond';
          playerId: string;
          proposalId: string;
          response: 'accept' | 'decline' | 'counter';
          counterTerms?: ProposalTerms;
      };

export type SingularitySimulationAction = {
    type: 'advanceSimulation';
    now: number;
    elapsedSeconds: number;
};

export type SingularityAction = SingularityPlayerAction | SingularityProposalAction | SingularitySimulationAction;

// ─── Presentation (wire-only, not persisted) ──────────────────────────────────

export interface SingularityActionPresentation {
    // Simulation tick deltas
    newEventLogEntries?: SerializedGameEvent[];
    newMacroHistoryEntries?: Array<{ date: string; indicators: MacroHistorySnapshot }>;
    /** Slim company financials so HUD cash/net worth stay current between full snapshots. */
    companiesFinancials?: Record<string, CompanyFinancialSync>;
    /** Macro fields needed for policy gates and currency display between full snapshots. */
    macroSync?: MacroTickSync;
    tickCount?: number;
    currentDate?: string;
    daysProcessed?: number;
    policyResolved?: boolean;
    /** Authoritative pause flag for clients (matches serializeGameState). */
    policyPauseForHumanVotes?: boolean;
    /** Serialized pending policy rows when queued, updated, or resolved. */
    pendingPolicyQuestions?: GameStateData['macro']['pendingPolicyQuestions'];
    policyDecisions?: Record<string, PolicyDecision>;
    gameCompleted?: boolean;
    // Player action results
    assetTradeResult?: { quantity?: number; executedPrice?: number };
    // Proposal results
    proposalId?: string;
    newProposalId?: string;
    aiResponse?: 'accept' | 'decline' | 'counter';
    acquisitionImpact?: unknown;
    playerDealEventId?: string;
}

// Wire format: action + optional presentation
export type SingularityWireAction = SingularityAction & {
    presentation?: SingularityActionPresentation;
};

export type { SingularityWireAction as SingularityGameActionMessage };
