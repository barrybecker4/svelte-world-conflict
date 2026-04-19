import type { ActionType } from './actionHandlers/types';
import type { GameStateData, PlayerRecord } from '$lib/game/types';

const ACTION_TYPES: readonly ActionType[] = [
    'budget_update',
    'rd_focus',
    'time_vote',
    'investment_order',
    'asset_trade',
    'recurring_asset_buy_cancel',
    'declare_bankruptcy',
    'policy_vote',
    'boot_vote',
    'stock_buyback',
    'loan_originate',
    'loan_payoff'
];

export function parseActionType(action: string): ActionType | null {
    if (typeof action !== 'string') return null;
    const trimmed = action.trim();
    if (ACTION_TYPES.includes(trimmed as ActionType)) return trimmed as ActionType;
    return null;
}

/**
 * Maps in-game validation strings from action handlers to HTTP status.
 * Prefer explicit `{ ok: false, status }` on the route for new errors.
 */
export function httpStatusForHandlerError(message: string): 404 | 400 | 403 {
    if (message.includes('not found')) return 404;
    if (message.includes('Invalid')) return 400;
    return 403;
}

type ActionSuccessResult = null | { assetTrade: { quantity?: number; executedPrice?: number } };

export function buildActionPayload(
    result: ActionSuccessResult,
    gameStatePayload?: GameStateData,
    meta?: { lastUpdateAt?: number; players?: PlayerRecord[] }
): Record<string, unknown> {
    const base =
        result && typeof result === 'object' && 'assetTrade' in result
            ? { success: true as const, assetTrade: result.assetTrade }
            : { success: true as const };
    if (gameStatePayload != null) {
        return {
            ...base,
            gameState: gameStatePayload,
            ...(meta?.lastUpdateAt != null ? { lastUpdateAt: meta.lastUpdateAt } : {}),
            ...(meta?.players?.length ? { players: meta.players } : {})
        };
    }
    return base;
}
