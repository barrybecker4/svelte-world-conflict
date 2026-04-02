import type { ActionType } from './actionHandlers';
import type { GameStateData } from '$lib/game/types';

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
    'stock_buyback'
];

export function parseActionType(action: string): ActionType | null {
    if (typeof action !== 'string') return null;
    const trimmed = action.trim();
    if (ACTION_TYPES.includes(trimmed as ActionType)) return trimmed as ActionType;
    return null;
}

export function actionErrorToStatus(errorMessage: string): 404 | 400 | 403 {
    if (errorMessage.includes('not found')) return 404;
    if (errorMessage.includes('Invalid')) return 400;
    return 403;
}

type ActionSuccessResult = null | { assetTrade: { quantity?: number; executedPrice?: number } };

export function buildActionPayload(
    result: ActionSuccessResult,
    gameStatePayload?: GameStateData,
    meta?: { lastUpdateAt?: number }
): Record<string, unknown> {
    const base =
        result && typeof result === 'object' && 'assetTrade' in result
            ? { success: true as const, assetTrade: result.assetTrade }
            : { success: true as const };
    if (gameStatePayload != null) {
        return {
            ...base,
            gameState: gameStatePayload,
            ...(meta?.lastUpdateAt != null ? { lastUpdateAt: meta.lastUpdateAt } : {})
        };
    }
    return base;
}
