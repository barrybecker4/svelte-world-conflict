import { describe, it, expect } from 'vitest';
import { httpStatusForHandlerError, buildActionPayload, parseActionType } from '../actionRouteHelpers';

describe('httpStatusForHandlerError', () => {
    it('returns 404 only for missing game/company resources', () => {
        expect(httpStatusForHandlerError('Game not found')).toBe(404);
        expect(httpStatusForHandlerError('Company not found')).toBe(404);
    });

    it('returns 400 for Invalid and policy vote client errors', () => {
        expect(httpStatusForHandlerError('Invalid budget')).toBe(400);
        expect(httpStatusForHandlerError('Invalid action')).toBe(400);
        expect(httpStatusForHandlerError('Policy question not found or already resolved')).toBe(400);
        expect(httpStatusForHandlerError('You have already voted on this question')).toBe(400);
    });

    it('returns 403 for other messages', () => {
        expect(httpStatusForHandlerError('Player not found')).toBe(403);
        expect(httpStatusForHandlerError('Not your turn')).toBe(403);
        expect(httpStatusForHandlerError('Forbidden')).toBe(403);
    });
});

describe('parseActionType', () => {
    it('returns action type for valid actions', () => {
        expect(parseActionType('policy_vote')).toBe('policy_vote');
        expect(parseActionType('budget_update')).toBe('budget_update');
        expect(parseActionType('recurring_asset_buy_cancel')).toBe('recurring_asset_buy_cancel');
        expect(parseActionType('loan_originate')).toBe('loan_originate');
        expect(parseActionType('loan_payoff')).toBe('loan_payoff');
        expect(parseActionType('dividend_rate_update')).toBe('dividend_rate_update');
    });

    it('returns null for invalid action', () => {
        expect(parseActionType('invalid_action')).toBeNull();
        expect(parseActionType('')).toBeNull();
    });
});

describe('buildActionPayload', () => {
    it('returns success only when no result and no gameState', () => {
        const payload = buildActionPayload(null);
        expect(payload).toEqual({ success: true });
    });

    it('includes assetTrade when result has assetTrade', () => {
        const result = { assetTrade: { quantity: 10, executedPrice: 100 } };
        const payload = buildActionPayload(result);
        expect(payload).toEqual({ success: true, assetTrade: result.assetTrade });
    });

    it('includes gameState when provided', () => {
        const gameState = { config: {}, eventLog: [] } as never;
        const payload = buildActionPayload(null, gameState);
        expect(payload).toEqual({ success: true, gameState });
    });

    it('includes lastUpdateAt when provided with gameState', () => {
        const gameState = { config: {}, eventLog: [] } as never;
        const payload = buildActionPayload(null, gameState, { lastUpdateAt: 999 });
        expect(payload).toEqual({ success: true, gameState, lastUpdateAt: 999 });
    });
});
