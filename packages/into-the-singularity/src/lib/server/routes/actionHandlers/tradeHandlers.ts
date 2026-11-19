import { normalizeCompanyRecurringFields } from '#lib/game/market/recurringAssetBuyWeekly.js';
import { executeImmediateAssetTrade, executeImmediateStakeSell } from '#lib/game/market/investments.js';
import { MIN_SHARES_OUTSTANDING, isTradableIndexAsset } from '#lib/game/constants/gameConstants.js';
import type { Company, GameRecord, GameState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import type { AssetTradePayload } from './types';
import { refreshCompanyNetWorth } from './shared';

type TradePayload = {
    side?: string;
    asset?: string | { type: string; playerId?: string };
    amount?: number;
    recurring?: boolean;
};

export function handleAssetTrade(
    game: GameRecord,
    company: Company,
    data: unknown
): string | null | { assetTrade: AssetTradePayload } {
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as TradePayload;
    const side = payload?.side;
    const asset = payload?.asset;
    const amount = payload?.amount;
    if (side !== 'buy' && side !== 'sell') return 'Invalid trade side';
    if (typeof amount !== 'number' || amount <= 0) return 'Invalid amount';

    const state = game.gameState!;
    if (isStakeSellAsset(side, asset)) {
        return executeStakeSellBranch(game, company, asset.playerId, amount, state);
    }

    const standardError = validateIndexAssetForTrade(side, asset, state);
    if (standardError) return standardError;

    const indexAsset = asset as string;
    const result = executeImmediateAssetTrade(company, side, indexAsset, amount, state.macro, state.companies);
    if (!result.success) return result.error ?? 'Trade failed';
    refreshCompanyNetWorth(game, company);
    applyRecurringBuyIfRequested(company, side, indexAsset as TradableAsset, amount, payload.recurring === true);
    return { assetTrade: { quantity: result.quantity, executedPrice: result.executedPrice } };
}

function executeStakeSellBranch(
    game: GameRecord,
    company: Company,
    targetFounderId: string,
    amount: number,
    state: GameState
): string | null | { assetTrade: AssetTradePayload } {
    const result = executeImmediateStakeSell(company, targetFounderId, amount, state.macro, state.companies);
    if (!result.success) return result.error ?? 'Trade failed';
    refreshCompanyNetWorth(game, company);
    return { assetTrade: { quantity: result.quantity, executedPrice: result.executedPrice } };
}

function validateIndexAssetForTrade(
    side: string,
    asset: string | { type: string; playerId?: string } | undefined,
    state: GameState
): string | null {
    if (typeof asset !== 'string' || !isTradableIndexAsset(asset)) return 'Invalid asset';
    const standard = state.macro.monetaryStandard;
    if (side === 'buy' && asset === 'bitcoin' && standard === 'bitcoin') {
        return 'Cannot buy bitcoin under bitcoin standard';
    }
    if (side === 'sell' && asset === 'bitcoin' && standard === 'bitcoin') {
        return 'Cannot sell bitcoin under bitcoin standard';
    }
    if (asset === 'bond_index' && standard === 'bitcoin') return 'Bonds are not tradable under Bitcoin standard';
    return null;
}

function applyRecurringBuyIfRequested(
    company: Company,
    side: string,
    asset: TradableAsset,
    amount: number,
    recurring: boolean
): void {
    if (side !== 'buy' || !recurring || company.isAI) return;
    normalizeCompanyRecurringFields(company);
    const list = [...(company.recurringAssetBuys ?? [])];
    const idx = list.findIndex(o => o.asset === asset);
    const entry = { asset, amount };
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);
    company.recurringAssetBuys = list;
    delete company.recurringAssetBuy;
}

export function handleRecurringAssetBuyCancel(company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    normalizeCompanyRecurringFields(company);
    const asset = (data as { asset?: string } | null)?.asset;
    if (typeof asset === 'string') {
        if (!isTradableIndexAsset(asset)) {
            return 'Invalid asset';
        }
        const list = (company.recurringAssetBuys ?? []).filter(o => o.asset !== asset);
        company.recurringAssetBuys = list.length > 0 ? list : undefined;
        delete company.recurringAssetBuy;
        return null;
    }
    if (asset != null) return 'Invalid asset';
    company.recurringAssetBuys = undefined;
    company.recurringAssetBuy = undefined;
    return null;
}

function isStakeSellAsset(
    side: string,
    asset: string | { type: string; playerId?: string } | undefined
): asset is { type: 'player_company'; playerId: string } {
    return (
        side === 'sell' &&
        typeof asset === 'object' &&
        asset !== null &&
        asset.type === 'player_company' &&
        typeof asset.playerId === 'string'
    );
}

export function handleStockBuyback(game: GameRecord, company: Company, data: unknown): string | null {
    if (company.status !== 'active') return 'Company is not active';
    const amount = (data as { amount?: number })?.amount;
    if (typeof amount !== 'number' || amount <= 0) return 'Invalid buyback amount';
    if (company.cash < amount) return 'Insufficient cash for buyback';
    if (company.sharePrice <= 0) return 'Share price must be positive to execute buyback';
    const sharesToRetire = Math.floor(amount / company.sharePrice);
    if (sharesToRetire <= 0) return 'Amount too small to retire any shares';
    const newSharesOutstanding = company.sharesOutstanding - sharesToRetire;
    if (newSharesOutstanding < MIN_SHARES_OUTSTANDING) {
        return `Buyback would reduce shares below minimum (${MIN_SHARES_OUTSTANDING.toLocaleString()})`;
    }
    company.cash -= amount;
    company.sharesOutstanding = newSharesOutstanding;
    company.sharePrice = company.valuation / company.sharesOutstanding;

    refreshCompanyNetWorth(game, company);
    return null;
}
