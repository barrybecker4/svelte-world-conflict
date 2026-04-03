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

export type ImmediateTradeResult = {
    success: boolean;
    error?: string;
    reason?: InvestmentTradeFailureReason;
    quantity?: number;
    executedPrice?: number;
};

export function tradeReasonFromQuoteError(message: string): InvestmentTradeFailureReason {
    if (message === 'Target company not found') return 'target_not_found';
    if (message.startsWith('Invalid asset price')) return 'asset_price_unavailable';
    return 'quote_error';
}

export function tradeReasonFromBuySellError(message: string): InvestmentTradeFailureReason {
    if (message === 'Insufficient cash') return 'insufficient_cash';
    if (message === 'Insufficient shares') return 'insufficient_shares';
    if (message.startsWith('Insufficient ') && message.endsWith(' holdings')) return 'insufficient_holdings';
    return 'quote_error';
}
