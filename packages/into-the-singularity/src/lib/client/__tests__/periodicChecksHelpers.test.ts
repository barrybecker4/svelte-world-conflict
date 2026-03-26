import { describe, it, expect } from 'vitest';
import {
    computeBlackSwanEvents,
    computeBankruptCompany,
    findUnseenSharePriceWarning,
    findUnseenOtherBankruptcyEvent,
    applyEventLogChecks,
    type PeriodicChecksResultMutable,
    getFirstUnvotedPendingQuestion,
    shouldShowPolicyModal,
    buildInitialResult
} from '../periodic/periodicChecksHelpers';
import type { Company, ActiveEvent, GameEvent, PendingPolicyQuestion } from '$lib/game/types';

function makeCompany(
    overrides: Partial<Company> & { id: string; founderId: string; status: Company['status'] }
): Company {
    return {
        name: 'Co',
        sharePrice: 1,
        netWorth: 0,
        cash: 0,
        ...overrides
    } as Company;
}

function makeGameEvent(overrides: Partial<GameEvent> & { id: string; type: GameEvent['type'] }): GameEvent {
    return {
        timestamp: new Date(),
        title: '',
        description: '',
        ...overrides
    } as GameEvent;
}

describe('computeBlackSwanEvents', () => {
    it('returns new events after lastEventCount and excludes world event dialog ids', () => {
        const activeEvents: ActiveEvent[] = [
            {
                id: 'ev1',
                name: 'E1',
                description: 'D1',
                startDate: new Date(),
                endDate: null,
                severity: 2,
                appliedEffects: [],
                isGood: false
            },
            {
                id: 'bitcoin_standard_approaching',
                name: 'B',
                description: 'D',
                startDate: new Date(),
                endDate: null,
                severity: 2,
                appliedEffects: [],
                isGood: true
            }
        ];
        const result = computeBlackSwanEvents(0, activeEvents, new Set());
        expect(result.blackSwanEvents).toHaveLength(1);
        expect(result.blackSwanEvents[0].id).toBe('ev1');
        expect(result.lastEventCount).toBe(2);
    });

    it('returns empty when there are no active events', () => {
        const result = computeBlackSwanEvents(2, [], new Set());
        expect(result.blackSwanEvents).toHaveLength(0);
        expect(result.lastEventCount).toBe(2);
    });

    it('returns unseen active events even when one expired and one new event keeps the count flat', () => {
        const activeEvents: ActiveEvent[] = [
            {
                id: 'new_event',
                name: 'New',
                description: 'D',
                startDate: new Date(),
                endDate: null,
                severity: 3,
                appliedEffects: [],
                isGood: false
            }
        ];
        const seenEventIds = new Set<string>(['old_event']);
        const result = computeBlackSwanEvents(1, activeEvents, seenEventIds);
        expect(result.blackSwanEvents.map(event => event.id)).toEqual(['new_event']);
        expect(result.lastEventCount).toBe(1);
    });

    it('returns no events when initial join guard is active', () => {
        const activeEvents: ActiveEvent[] = [
            {
                id: 'ev1',
                name: 'E1',
                description: 'D1',
                startDate: new Date(),
                endDate: null,
                severity: 2,
                appliedEffects: [],
                isGood: false
            }
        ];
        const result = computeBlackSwanEvents(-1, activeEvents, new Set());
        expect(result.blackSwanEvents).toEqual([]);
        expect(result.lastEventCount).toBe(1);
    });
});

describe('computeBankruptCompany', () => {
    it('returns company when transition active -> bankrupt', () => {
        const company = makeCompany({ id: 'c1', founderId: 'p1', status: 'bankrupt' });
        const result = computeBankruptCompany('active', 'bankrupt', company);
        expect(result).toBe(company);
    });

    it('returns null when previous status is not active', () => {
        const company = makeCompany({ id: 'c1', founderId: 'p1', status: 'bankrupt' });
        expect(computeBankruptCompany('bankrupt', 'bankrupt', company)).toBeNull();
    });

    it('returns null when current status is not bankrupt', () => {
        const company = makeCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        expect(computeBankruptCompany('active', 'active', company)).toBeNull();
    });
});

describe('findUnseenSharePriceWarning', () => {
    it('returns first unseen share_price_warning for company', () => {
        const eventLog: GameEvent[] = [
            makeGameEvent({ id: 'e1', type: 'share_price_warning', companyId: 'c1' }),
            makeGameEvent({ id: 'e2', type: 'share_price_warning', companyId: 'c1' })
        ];
        const seen = new Set<string>(['e1']);
        const result = findUnseenSharePriceWarning(eventLog, 'c1', seen);
        expect(result?.id).toBe('e2');
    });

    it('returns null when all are seen', () => {
        const eventLog: GameEvent[] = [makeGameEvent({ id: 'e1', type: 'share_price_warning', companyId: 'c1' })];
        const seen = new Set<string>(['e1']);
        expect(findUnseenSharePriceWarning(eventLog, 'c1', seen)).toBeNull();
    });
});

describe('findUnseenOtherBankruptcyEvent', () => {
    it('returns unseen company_bankrupt for another company that is bankrupt', () => {
        const eventLog: GameEvent[] = [makeGameEvent({ id: 'e1', type: 'company_bankrupt', companyId: 'c2' })];
        const companies = new Map<string, Company>([
            ['c2', makeCompany({ id: 'c2', founderId: 'p2', status: 'bankrupt' })]
        ]);
        const result = findUnseenOtherBankruptcyEvent(eventLog, 'c1', new Set(), companies);
        expect(result?.id).toBe('e1');
    });

    it('returns null when that company is not bankrupt in map', () => {
        const eventLog: GameEvent[] = [makeGameEvent({ id: 'e1', type: 'company_bankrupt', companyId: 'c2' })];
        const companies = new Map<string, Company>([
            ['c2', makeCompany({ id: 'c2', founderId: 'p2', status: 'active' })]
        ]);
        expect(findUnseenOtherBankruptcyEvent(eventLog, 'c1', new Set(), companies)).toBeNull();
    });
});

function makePendingQuestion(questionId: string, votes: Map<string, unknown> = new Map()): PendingPolicyQuestion {
    return {
        question: {
            id: questionId,
            milestoneId: 'm1',
            questionText: 'Q',
            baseProbability: 0,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        },
        resolved: false,
        votes: votes as Map<string, { vote: 'yes' | 'no'; lobbyDollars: number }>,
        deadline: new Date()
    } as PendingPolicyQuestion;
}

describe('getFirstUnvotedPendingQuestion', () => {
    it('returns first unresolved question without player vote', () => {
        const pending: PendingPolicyQuestion[] = [
            makePendingQuestion('q1', new Map()),
            makePendingQuestion('q2', new Map([['player1', { vote: 'yes', lobbyDollars: 0 }]]))
        ];
        const result = getFirstUnvotedPendingQuestion(pending, 'player1');
        expect(result?.question.id).toBe('q1');
    });

    it('returns undefined when no pending or all voted', () => {
        const pending: PendingPolicyQuestion[] = [
            makePendingQuestion('q1', new Map([['player1', { vote: 'yes', lobbyDollars: 0 }]]))
        ];
        expect(getFirstUnvotedPendingQuestion(pending, 'player1')).toBeUndefined();
    });
});

describe('shouldShowPolicyModal', () => {
    it('returns true when pending has unvoted question and company active and not prompted', () => {
        const firstUnvoted = makePendingQuestion('q1', new Map());
        const pending = [firstUnvoted];
        const prompted = new Set<string>();
        expect(shouldShowPolicyModal(pending, 'p1', 'active', firstUnvoted, prompted)).toBe(true);
    });

    it('returns false when company status is not active', () => {
        const firstUnvoted = makePendingQuestion('q1', new Map());
        expect(shouldShowPolicyModal([firstUnvoted], 'p1', 'bankrupt', firstUnvoted, new Set())).toBe(false);
    });

    it('returns false when question already prompted', () => {
        const firstUnvoted = makePendingQuestion('q1', new Map());
        expect(shouldShowPolicyModal([firstUnvoted], 'p1', 'active', firstUnvoted, new Set(['q1']))).toBe(false);
    });
});

describe('buildInitialResult', () => {
    it('copies state counts and returns empty events', () => {
        const state = {
            lastEventCount: 5,
            lastPolicyDebugLog: 100,
            policyQuestionsPrompted: new Set<string>(),
            previousCompanyStatus: 'active' as const,
            seenSharePriceWarningIds: new Set<string>(),
            seenBankruptcyEventIds: new Set<string>(),
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
        const result = buildInitialResult(state);
        expect(result.lastEventCount).toBe(5);
        expect(result.previousCompanyStatus).toBe('active');
        expect(result.blackSwanEvents).toEqual([]);
        expect(result.showPolicyModal).toBe(false);
    });
});

describe('applyEventLogChecks', () => {
    it('shows warning and marks related warning ids when still in danger', () => {
        const company = makeCompany({
            id: 'c1',
            founderId: 'p1',
            status: 'active',
            sharePrice: 0.5,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100
        });
        const eventLog: GameEvent[] = [
            makeGameEvent({ id: 'w1', type: 'share_price_warning', companyId: 'c1' }),
            makeGameEvent({
                id: 'w2',
                type: 'share_price_warning',
                data: { companyIds: ['c1', 'c2'] } as unknown as GameEvent['data']
            })
        ];
        const state = {
            lastEventCount: 0,
            previousCompanyStatus: 'active' as const,
            seenSharePriceWarningIds: new Set<string>(),
            seenBankruptcyEventIds: new Set<string>(),
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
        const result: PeriodicChecksResultMutable = {
            blackSwanEvents: [],
            lastEventCount: 0,
            bankruptCompany: null,
            previousCompanyStatus: 'active' as const,
            otherPlayerBankruptEvent: null,
            stockPriceWarningEvent: null
        };

        applyEventLogChecks({ eventLog, macro: { monetaryStandard: 'fiat' } as never }, company, state, result);
        expect(result.stockPriceWarningEvent?.id).toBe('w1');
        expect(state.seenSharePriceWarningIds.has('w1')).toBe(true);
        expect(state.seenSharePriceWarningIds.has('w2')).toBe(true);
    });

    it('marks warning as seen but does not show when no longer in danger', () => {
        const company = makeCompany({
            id: 'c1',
            founderId: 'p1',
            status: 'active',
            sharePrice: 1.2,
            valuationAtStartOfYear: 100,
            sharesOutstanding: 100
        });
        const eventLog: GameEvent[] = [makeGameEvent({ id: 'w1', type: 'share_price_warning', companyId: 'c1' })];
        const state = {
            lastEventCount: 0,
            previousCompanyStatus: 'active' as const,
            seenSharePriceWarningIds: new Set<string>(),
            seenBankruptcyEventIds: new Set<string>(),
            seenWorldEventDialogIds: new Set<string>(),
            seenBlackSwanDialogEventIds: new Set<string>()
        };
        const result: PeriodicChecksResultMutable = {
            blackSwanEvents: [],
            lastEventCount: 0,
            bankruptCompany: null,
            previousCompanyStatus: 'active' as const,
            otherPlayerBankruptEvent: null,
            stockPriceWarningEvent: null
        };

        applyEventLogChecks({ eventLog, macro: { monetaryStandard: 'fiat' } as never }, company, state, result);
        expect(result.stockPriceWarningEvent).toBeNull();
        expect(state.seenSharePriceWarningIds.has('w1')).toBe(true);
    });
});
