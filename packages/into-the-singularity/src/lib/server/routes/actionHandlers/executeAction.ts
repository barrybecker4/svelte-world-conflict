import { applyGameEndChecks } from '#lib/server/game/lifecycle/gameEndChecks.js';
import { appendGameEndEvent } from '#lib/server/game/lifecycle/appendGameEndEvent.js';
import {
    handleBudgetUpdate,
    handleDividendRateUpdate,
    handleInvestmentOrder,
    handlePolicyVote,
    handleRdFocus,
    handleTimeVote
} from './basicHandlers';
import { handleAssetTrade, handleRecurringAssetBuyCancel, handleStockBuyback } from './tradeHandlers';
import { handleLoanOriginate, handleLoanPayoff } from './loanHandlers';
import { handleBootVote, handleDeclareBankruptcy } from './socialHandlers';
import { ensureDeserialized, findCompanyByPlayerId } from './shared';
import type { ActionContext, AssetTradePayload, ExecuteActionResult } from './types';
import { httpStatusForHandlerError } from './handlerHttpStatus';

export function executeAction(ctx: ActionContext): ExecuteActionResult {
    const { game, playerId, action, data } = ctx;
    if (!game.gameState) {
        return { ok: false, status: 404, message: 'Game not found' };
    }

    ensureDeserialized(game);
    const company = findCompanyByPlayerId(game, playerId);
    if (!company) {
        return { ok: false, status: 404, message: 'Company not found' };
    }

    const macro = game.gameState.macro;
    if (macro?.awayPlayerId === playerId) {
        macro.awayPlayerId = null;
        macro.awayPlayerName = null;
        macro.awaySince = undefined;
        macro.bootVotes = new Set<string>();
    }

    let error: string | null = null;
    let assetTradePayload: AssetTradePayload | null = null;
    switch (action) {
        case 'budget_update':
            error = handleBudgetUpdate(company, data);
            break;
        case 'rd_focus':
            error = handleRdFocus(company, data);
            break;
        case 'time_vote':
            error = handleTimeVote(game, company, playerId, data);
            break;
        case 'investment_order':
            error = handleInvestmentOrder(company, data);
            break;
        case 'asset_trade': {
            const tradeResult = handleAssetTrade(game, company, data);
            if (typeof tradeResult === 'string') error = tradeResult;
            if (tradeResult && typeof tradeResult === 'object') assetTradePayload = tradeResult.assetTrade;
            break;
        }
        case 'recurring_asset_buy_cancel':
            error = handleRecurringAssetBuyCancel(company, data);
            break;
        case 'policy_vote':
            error = handlePolicyVote(game, company, playerId, data);
            break;
        case 'declare_bankruptcy':
            error = handleDeclareBankruptcy(company, game);
            break;
        case 'stock_buyback':
            error = handleStockBuyback(game, company, data);
            break;
        case 'loan_originate':
            error = handleLoanOriginate(game, company, data);
            break;
        case 'loan_payoff':
            error = handleLoanPayoff(game, company, data);
            break;
        case 'boot_vote':
            error = handleBootVote(game, company, playerId);
            break;
        case 'dividend_rate_update':
            error = handleDividendRateUpdate(company, data);
            break;
        default:
            return { ok: false, status: 400, message: 'Invalid action' };
    }
    if (error !== null) {
        return { ok: false, status: httpStatusForHandlerError(error), message: error };
    }
    if (applyGameEndChecks(game, game.gameState)) {
        appendGameEndEvent(game.gameState, game);
    }
    return assetTradePayload ? { ok: true, assetTrade: assetTradePayload } : { ok: true };
}
