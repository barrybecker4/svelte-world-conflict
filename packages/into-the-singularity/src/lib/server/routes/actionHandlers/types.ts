import type { GameRecord } from '#lib/game/types.js';

export type ActionType =
    | 'budget_update'
    | 'rd_focus'
    | 'time_vote'
    | 'investment_order'
    | 'asset_trade'
    | 'recurring_asset_buy_cancel'
    | 'declare_bankruptcy'
    | 'policy_vote'
    | 'boot_vote'
    | 'stock_buyback'
    | 'loan_originate'
    | 'loan_payoff'
    | 'dividend_rate_update';

export interface ActionContext {
    game: GameRecord;
    playerId: string;
    action: ActionType;
    data: unknown;
}

export interface AssetTradePayload {
    quantity?: number;
    executedPrice?: number;
}

export type ExecuteActionResult =
    | { ok: true; assetTrade?: AssetTradePayload }
    | { ok: false; status: 400 | 403 | 404; message: string };
