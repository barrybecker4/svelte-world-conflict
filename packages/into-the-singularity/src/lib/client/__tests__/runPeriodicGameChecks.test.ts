import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { logger } from 'multiplayer-framework/shared';
import { runPeriodicGameChecks } from '../periodic/runPeriodicGameChecks';
import type { GameState, Company, MacroState, GameEvent } from '#lib/game/types.js';

function makeCompany(overrides: Partial<Company> & { id: string; founderId: string }): Company {
    return {
        name: 'Co',
        sharePrice: 1,
        netWorth: 0,
        cash: 0,
        status: 'active',
        ...overrides
    } as Company;
}

function makeMinimalGameState(
    overrides: Partial<GameState> & { macro: MacroState; companies: Map<string, Company> }
): GameState {
    return {
        config: {} as GameState['config'],
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [],
        currentDate: new Date('2026-03-15T12:00:00Z'),
        ...overrides
    } as GameState;
}

function basePeriodicState() {
    return {
        lastEventCount: 0,
        lastPolicyDebugLog: 0,
        previousCompanyStatus: 'active' as const,
        seenSharePriceWarningIds: new Set<string>(),
        lastAcknowledgedSharePriceWarningYear: null as number | null,
        seenBankruptcyEventIds: new Set<string>(),
        seenWorldEventDialogIds: new Set<string>(),
        seenBlackSwanDialogEventIds: new Set<string>()
    };
}

describe('runPeriodicGameChecks', () => {
    let debugSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
        debugSpy = vi.spyOn(logger, 'debug').mockImplementation(() => {});
    });

    afterEach(() => {
        debugSpy.mockRestore();
    });

    it('returns empty result when game state or company is null', () => {
        const state = basePeriodicState();
        const resEmpty = runPeriodicGameChecks(null, makeCompany({ id: 'c1', founderId: 'p1' }), state);
        expect(resEmpty.blackSwanEvents).toEqual([]);

        const gs = makeMinimalGameState({
            macro: { activeEvents: [] } as unknown as MacroState,
            companies: new Map()
        });
        const resNoCompany = runPeriodicGameChecks(gs, null, state);
        expect(resNoCompany.blackSwanEvents).toEqual([]);
    });

    it('does not log empty debug message on successful path when throttle window elapsed', () => {
        const company = makeCompany({ id: 'c1', founderId: 'p1' });
        const gs = makeMinimalGameState({
            macro: { activeEvents: [] } as unknown as MacroState,
            companies: new Map([['c1', company]]),
            eventLog: []
        });
        const state = { ...basePeriodicState(), lastPolicyDebugLog: 0 };
        runPeriodicGameChecks(gs, company, state);
        const emptyDebugCalls = debugSpy.mock.calls.filter(c => c[0] === '');
        expect(emptyDebugCalls).toHaveLength(0);
    });

    it('suppresses stock price warning when year is still within acknowledged year', () => {
        const company = makeCompany({
            id: 'c1',
            founderId: 'p1',
            sharePrice: 0.2,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100
        });
        const eventLog: GameEvent[] = [
            {
                id: 'w1',
                type: 'share_price_warning',
                companyId: 'c1',
                timestamp: new Date(),
                title: '',
                description: ''
            } as GameEvent
        ];
        const gs = makeMinimalGameState({
            macro: { activeEvents: [], monetaryStandard: 'fiat' } as unknown as MacroState,
            companies: new Map([['c1', company]]),
            eventLog,
            currentDate: new Date('2026-06-01T12:00:00Z')
        });
        const state = { ...basePeriodicState(), lastAcknowledgedSharePriceWarningYear: 2026 };
        const res = runPeriodicGameChecks(gs, company, state);
        expect(res.stockPriceWarningEvent).toBeNull();
    });

    it('shows stock warning when game year is past acknowledged year', () => {
        const company = makeCompany({
            id: 'c1',
            founderId: 'p1',
            sharePrice: 0.2,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100
        });
        const eventLog: GameEvent[] = [
            {
                id: 'w1',
                type: 'share_price_warning',
                companyId: 'c1',
                timestamp: new Date(),
                title: '',
                description: ''
            } as GameEvent
        ];
        const gs = makeMinimalGameState({
            macro: { activeEvents: [], monetaryStandard: 'fiat' } as unknown as MacroState,
            companies: new Map([['c1', company]]),
            eventLog,
            currentDate: new Date('2027-01-01T12:00:00Z')
        });
        const state = { ...basePeriodicState(), lastAcknowledgedSharePriceWarningYear: 2026 };
        const res = runPeriodicGameChecks(gs, company, state);
        expect(res.stockPriceWarningEvent?.id).toBe('w1');
    });

    it('does not suppress warning when currentDate is invalid (no finite calendar year)', () => {
        const company = makeCompany({
            id: 'c1',
            founderId: 'p1',
            sharePrice: 0.2,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100
        });
        const eventLog: GameEvent[] = [
            {
                id: 'w1',
                type: 'share_price_warning',
                companyId: 'c1',
                timestamp: new Date(),
                title: '',
                description: ''
            } as GameEvent
        ];
        const gs = makeMinimalGameState({
            macro: { activeEvents: [], monetaryStandard: 'fiat' } as unknown as MacroState,
            companies: new Map([['c1', company]]),
            eventLog,
            currentDate: new Date(Number.NaN)
        });
        const state = { ...basePeriodicState(), lastAcknowledgedSharePriceWarningYear: 2026 };
        const res = runPeriodicGameChecks(gs, company, state);
        expect(res.stockPriceWarningEvent?.id).toBe('w1');
    });
});
