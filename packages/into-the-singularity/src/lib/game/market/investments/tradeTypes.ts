export type InvestmentTradeFailureReason =
    | 'invalid_quantity'
    | 'target_not_found'
    | 'target_inactive'
    | 'insufficient_shares'
    | 'invalid_asset'
    | 'invalid_amount'
    | 'bitcoin_standard_buy_blocked'
    | 'bitcoin_standard_sell_blocked'
    | 'bonds_bitcoin_standard_blocked'
    | 'asset_price_unavailable'
    | 'insufficient_cash'
    | 'insufficient_holdings'
    | 'quote_error';

export type TradeFailureContext = {
    tradableAsset?: string;
};

export function tradeFailureMessage(reason: InvestmentTradeFailureReason, ctx?: TradeFailureContext): string {
    switch (reason) {
        case 'invalid_quantity':
            return 'Invalid quantity';
        case 'target_not_found':
            return 'Target company not found';
        case 'target_inactive':
            return 'Cannot trade stake in an acquired or bankrupt company';
        case 'insufficient_shares':
            return 'Insufficient shares';
        case 'invalid_asset':
            return 'Invalid asset';
        case 'invalid_amount':
            return 'Invalid amount';
        case 'bitcoin_standard_buy_blocked':
            return 'Cannot buy bitcoin under bitcoin standard';
        case 'bitcoin_standard_sell_blocked':
            return 'Cannot sell bitcoin under bitcoin standard';
        case 'bonds_bitcoin_standard_blocked':
            return 'Bonds are not tradable under Bitcoin standard';
        case 'asset_price_unavailable':
            return ctx?.tradableAsset != null
                ? `Invalid asset price for ${ctx.tradableAsset}`
                : 'Asset price not available';
        case 'insufficient_cash':
            return 'Insufficient cash';
        case 'insufficient_holdings':
            return `Insufficient ${ctx?.tradableAsset ?? 'asset'} holdings`;
        case 'quote_error':
            return 'Trade could not be completed';
    }
}

export type ImmediateTradeResult = {
    success: boolean;
    error?: string;
    reason?: InvestmentTradeFailureReason;
    quantity?: number;
    executedPrice?: number;
};
