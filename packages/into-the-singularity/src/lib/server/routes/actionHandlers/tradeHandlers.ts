import { executeImmediateAssetTrade, executeImmediateStakeSell } from '$lib/game/market/investments';
import { MIN_SHARES_OUTSTANDING } from '$lib/game/constants/gameConstants';
import type { Company, GameRecord } from '$lib/game/types';
import type { AssetTradePayload } from './types';
import { refreshCompanyNetWorth } from './shared';

const VALID_ASSETS = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

export function handleAssetTrade(
    game: GameRecord,
    company: Company,
    data: unknown
): string | null | { assetTrade: AssetTradePayload } {
    if (company.status !== 'active') return 'Company is not active';
    const payload = data as { side?: string; asset?: string | { type: string; playerId?: string }; amount?: number };
    const side = payload?.side;
    const asset = payload?.asset;
    const amount = payload?.amount;
    if (side !== 'buy' && side !== 'sell') return 'Invalid trade side';
    if (typeof amount !== 'number' || amount <= 0) return 'Invalid amount';

    const state = game.gameState!;
    if (isStakeSellAsset(side, asset)) {
        const result = executeImmediateStakeSell(company, asset.playerId, amount, state.macro, state.companies);
        if (!result.success) return result.error ?? 'Trade failed';
        refreshCompanyNetWorth(game, company);
        return { assetTrade: { quantity: result.quantity, executedPrice: result.executedPrice } };
    }

    if (typeof asset !== 'string' || !VALID_ASSETS.includes(asset)) return 'Invalid asset';
    const standard = state.macro.monetaryStandard;
    if (side === 'buy' && asset === 'bitcoin' && standard === 'bitcoin') {
        return 'Cannot buy bitcoin under bitcoin standard';
    }
    if (side === 'sell' && asset === 'bitcoin' && standard === 'bitcoin') {
        return 'Cannot sell bitcoin under bitcoin standard';
    }
    if (asset === 'bond_index' && standard === 'bitcoin') return 'Bonds are not tradable under Bitcoin standard';

    const result = executeImmediateAssetTrade(company, side, asset, amount, state.macro, state.companies);
    if (!result.success) return result.error ?? 'Trade failed';
    refreshCompanyNetWorth(game, company);
    return { assetTrade: { quantity: result.quantity, executedPrice: result.executedPrice } };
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
