import { describe, it, expect } from 'vitest';
import { serializeGameState, serializeGameStateForBroadcast } from '../gameStateSerializer';
import { minimalGameState, minimalMacro, minimalCompany } from '../../ai/__tests__/aiTestHelpers';
import type { PendingPolicyQuestion } from '#lib/game/types.js';
import { TimeControlImpl } from '../../time/TimeControl';
import { TECH_MILESTONES } from '#lib/game/techTree/techTreeMilestonesData.js';

describe('serializeGameState', () => {
    it('converts companies Map to object and currentDate to ISO string', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.macro = minimalMacro();
        state.companies.set('c1', minimalCompany({ id: 'c1' }) as any);
        const serialized = serializeGameState(state);
        expect(serialized.companies).toHaveProperty('c1');
        expect(serialized.companies.c1.id).toBe('c1');
        expect(typeof serialized.currentDate).toBe('string');
        expect(serialized.currentDate).toMatch(/^\d{4}-\d{2}-\d{2}/);
    });

    it('converts proposals Map to object', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.macro = minimalMacro();
        state.proposals.set('p1', {
            id: 'p1',
            fromCompanyId: 'a',
            toCompanyId: 'b',
            type: 'alliance',
            terms: {},
            status: 'pending',
            createdAt: new Date('2035-01-01'),
            expiresAt: new Date('2035-01-08')
        } as any);
        const serialized = serializeGameState(state);
        expect(serialized.proposals).toHaveProperty('p1');
        expect(serialized.proposals.p1.id).toBe('p1');
    });

    it('snapshots live tech milestone catalog so globalProgress persists', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.macro = minimalMacro();
        const serialized = serializeGameState(state);
        expect(serialized.techMilestones?.length).toBe(TECH_MILESTONES.length);
        expect(typeof serialized.techMilestones?.[0]?.globalProgress).toBe('number');
    });

    it('sets policyPauseForHumanVotes from the same rule as simulation (authoritative for clients)', () => {
        const pq: PendingPolicyQuestion = {
            question: {
                id: 'q1',
                milestoneId: 'm',
                questionText: 't',
                baseProbability: 0.5,
                requirements: [],
                effectsYes: [],
                effectsNo: []
            },
            resolved: false,
            votes: new Map(),
            deadline: new Date(),
            voteDeadlineAt: Date.now() + 60_000
        };
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        state.companies = new Map([
            ['c1', minimalCompany({ id: 'c1', founderId: 'p1' })],
            ['c2', minimalCompany({ id: 'c2', founderId: 'p2' })]
        ]);

        const humans = new Set(['p1', 'p2']);
        expect(serializeGameState(state, humans).macro.policyPauseForHumanVotes).toBe(true);

        pq.votes = new Map([
            ['p1', { vote: 'yes', lobbyDollars: 0 }],
            ['p2', { vote: 'yes', lobbyDollars: 0 }]
        ]);
        state.macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        expect(serializeGameState(state, humans).macro.policyPauseForHumanVotes).toBe(false);
    });
});

describe('serializeGameStateForBroadcast', () => {
    it('returns serialized state with trimmed eventLog', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        state.macro = minimalMacro();
        state.eventLog = Array.from({ length: 500 }, (_, i) => ({ timestamp: new Date(), index: i })) as any;
        const serialized = serializeGameStateForBroadcast(state);
        expect(serialized.eventLog.length).toBeLessThanOrEqual(500);
        expect(serialized.currentDate).toBeDefined();
    });

    it('strips server-only macro fields from broadcast payload', () => {
        const state = minimalGameState();
        state.timeControl = new TimeControlImpl(1);
        const macro = minimalMacro();
        (macro as any).lastGdpUpdate = new Date();
        (macro as any).aggregateWealth = 1e15;
        (macro as any).interestRateHistory = [0.05];
        state.macro = macro;
        const serialized = serializeGameStateForBroadcast(state);
        expect(serialized.macro).not.toHaveProperty('lastGdpUpdate');
        expect(serialized.macro).not.toHaveProperty('aggregateWealth');
        expect(serialized.macro).not.toHaveProperty('interestRateHistory');
    });
});
