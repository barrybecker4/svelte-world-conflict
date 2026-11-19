import { isTradableIndexAsset } from '#lib/game/constants/gameConstants.js';
import type { InvestmentOrder } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';

function isFiniteNumber(n: unknown): n is number {
    return typeof n === 'number' && Number.isFinite(n);
}

function isNonNegativeFinite(n: unknown): n is number {
    return isFiniteNumber(n) && n >= 0;
}

type ParseContext = { kind: 'budget'; index: number } | { kind: 'action' };

function label(ctx: ParseContext): string {
    return ctx.kind === 'budget' ? `Invalid budget: investmentOrders[${ctx.index}]` : 'Invalid investment order';
}

/**
 * Parses one client-supplied investment order (budget array item or POST action body).
 */
export function parseInvestmentOrderItem(raw: unknown, ctx: ParseContext): InvestmentOrder | string {
    const L = label(ctx);
    if (raw == null || typeof raw !== 'object') {
        return ctx.kind === 'budget' ? L : `${L}: payload must be an object`;
    }
    const o = raw as Record<string, unknown>;
    if (o.type !== 'market' && o.type !== 'limit') {
        return `${L}${ctx.kind === 'budget' ? '.type' : ': type must be market or limit'}`;
    }
    if (o.side !== 'buy' && o.side !== 'sell') {
        return `${L}${ctx.kind === 'budget' ? '.side' : ': side must be buy or sell'}`;
    }
    if (!isNonNegativeFinite(o.amount)) {
        return `${L}${ctx.kind === 'budget' ? '.amount' : ': amount must be a non-negative finite number'}`;
    }
    const assetResult = parseOrderAsset(o.asset, L, ctx);
    if (!assetResult.ok) return assetResult.message;
    const order: InvestmentOrder = {
        asset: assetResult.asset,
        type: o.type,
        side: o.side,
        amount: o.amount
    };
    if (o.limitPrice !== undefined) {
        if (!isNonNegativeFinite(o.limitPrice)) {
            return `${L}${ctx.kind === 'budget' ? '.limitPrice' : ': limitPrice must be a non-negative finite number'}`;
        }
        order.limitPrice = o.limitPrice;
    }
    if (o.strategyTag === 'ai_bitcoin_standard_conversion') {
        order.strategyTag = o.strategyTag;
    }
    return order;
}

type AssetParseResult = { ok: true; asset: InvestmentOrder['asset'] } | { ok: false; message: string };

function parseOrderAsset(raw: unknown, L: string, ctx: ParseContext): AssetParseResult {
    if (typeof raw === 'string') {
        if (isTradableIndexAsset(raw)) {
            return { ok: true, asset: raw as TradableAsset };
        }
        return {
            ok: false,
            message: `${L}${ctx.kind === 'budget' ? '.asset' : ': asset must be a known index or player_company object'}`
        };
    }
    if (raw == null || typeof raw !== 'object') {
        return {
            ok: false,
            message: `${L}${ctx.kind === 'budget' ? '.asset' : ': asset must be a string or object'}`
        };
    }
    const a = raw as Record<string, unknown>;
    if (a.type === 'player_company' && typeof a.playerId === 'string') {
        return { ok: true, asset: { type: 'player_company', playerId: a.playerId } };
    }
    return {
        ok: false,
        message: `${L}${ctx.kind === 'budget' ? '.asset' : ': invalid asset (expected index id or player_company)'}`
    };
}

export function parseInvestmentOrdersArray(raw: unknown): InvestmentOrder[] | string {
    if (raw == null) return [];
    if (!Array.isArray(raw)) return 'Invalid budget: investmentOrders must be an array';
    const out: InvestmentOrder[] = [];
    for (let i = 0; i < raw.length; i++) {
        const item = parseInvestmentOrderItem(raw[i], { kind: 'budget', index: i });
        if (typeof item === 'string') return item;
        out.push(item);
    }
    return out;
}
