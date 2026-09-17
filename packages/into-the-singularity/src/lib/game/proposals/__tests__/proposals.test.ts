import { describe, it, expect } from 'vitest';
import {
    createProposal,
    respondToProposal,
    cleanupExpiredProposals,
    expireProposalsByRespondDeadline,
    pruneOldProposals,
    hasPendingProposalsInvolvingHumans
} from '../proposals';
import { minimalGameState, minimalCompany } from '../../ai/__tests__/aiTestHelpers';
import { TimeControlImpl } from '../../time/TimeControl';
import { addDays } from '../../utils/dateUtils';

function gameStateForProposals() {
    const state = minimalGameState();
    state.timeControl = new TimeControlImpl(1);
    state.alliances = [];
    state.techMilestones = [];
    state.macroHistory = [];
    return state;
}

describe('createProposal', () => {
    it('adds proposal to game state and returns it', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));

        const proposal = createProposal(fromId, toId, 'alliance', {}, state);

        expect(proposal.fromCompanyId).toBe(fromId);
        expect(proposal.toCompanyId).toBe(toId);
        expect(proposal.type).toBe('alliance');
        expect(proposal.status).toBe('pending');
        expect(proposal.id).toBeDefined();
        expect(typeof proposal.respondDeadlineAt).toBe('number');
        expect(proposal.respondDeadlineAt!).toBeGreaterThan(Date.now() - 1000);
        expect(state.proposals.get(proposal.id)).toEqual(proposal);
    });
});

describe('respondToProposal', () => {
    it('returns error when proposal not found', () => {
        const state = gameStateForProposals();
        const result = respondToProposal('missing-id', 'accept', state);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Proposal not found');
    });

    it('returns error when proposal is not pending', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId, cash: 1e9 }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);
        proposal.status = 'declined';

        const result = respondToProposal(proposal.id, 'accept', state);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Proposal is no longer pending');
    });

    it('marks proposal expired when past expiresAt (game time)', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);
        state.currentDate = addDays(proposal.expiresAt, 1);

        const result = respondToProposal(proposal.id, 'accept', state);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Proposal has expired');
        expect(proposal.status).toBe('expired');
    });

    it('accepts and executes valid alliance proposal', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId, name: 'Company A' }));
        state.companies.set(toId, minimalCompany({ id: toId, name: 'Company B' }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);

        const result = respondToProposal(proposal.id, 'accept', state);
        expect(result.success).toBe(true);
        expect(proposal.status).toBe('accepted');
        expect(state.alliances.length).toBe(1);
    });

    it('appends player_deal event to event log on accept', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId, name: 'Acquirer Inc' }));
        state.companies.set(toId, minimalCompany({ id: toId, name: 'Target Ltd' }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);
        expect(state.eventLog.length).toBe(0);

        const result = respondToProposal(proposal.id, 'accept', state);
        expect(result.success).toBe(true);
        expect(state.eventLog.length).toBe(1);
        const dealEvent = state.eventLog[0];
        expect(dealEvent.type).toBe('player_deal');
        expect(dealEvent.title).toBe('Alliance');
        expect(dealEvent.description).toBe('Acquirer Inc and Target Ltd formed an alliance.');
        expect(dealEvent.data?.dealType).toBe('alliance');
        expect(dealEvent.data?.fromCompanyName).toBe('Acquirer Inc');
        expect(dealEvent.data?.toCompanyName).toBe('Target Ltd');
    });

    it('decline updates status', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);

        const result = respondToProposal(proposal.id, 'decline', state);
        expect(result.success).toBe(true);
        expect(proposal.status).toBe('declined');
    });

    it('returns error when counter without terms', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', { allianceDuration: 30 }, state);
        const result = respondToProposal(proposal.id, 'counter', state);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Counter offer requires terms');
        expect(proposal.status).toBe('pending');
    });

    it('accept fails when validation fails after offer (e.g. insufficient cash)', () => {
        const state = gameStateForProposals();
        const acquirer = minimalCompany({ id: 'acquirer', cash: 500_000, name: 'Acquirer' });
        const target = minimalCompany({ id: 'target', status: 'active', name: 'Target' });
        state.companies.set(acquirer.id, acquirer);
        state.companies.set(target.id, target);
        const proposal = createProposal(
            acquirer.id,
            target.id,
            'acquisition',
            { acquisitionPrice: 400_000, stockVsCash: 0 },
            state
        );
        acquirer.cash = 100_000;
        const result = respondToProposal(proposal.id, 'accept', state);
        expect(result.success).toBe(false);
        expect(result.error).toBe('Acquirer does not have enough cash');
        expect(proposal.status).toBe('pending');
    });

    it('counter with valid terms creates new proposal and returns newProposalId', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', { allianceDuration: 30 }, state);
        const counterTerms = { allianceDuration: 60, sharedResearch: true };
        const result = respondToProposal(proposal.id, 'counter', state, counterTerms);
        expect(result.success).toBe(true);
        expect(result.newProposalId).toBeDefined();
        expect(proposal.status).toBe('countered');
        const newProposal = result.newProposalId ? state.proposals.get(result.newProposalId) : undefined;
        expect(newProposal?.fromCompanyId).toBe(toId);
        expect(newProposal?.toCompanyId).toBe(fromId);
        expect(newProposal?.terms.allianceDuration).toBe(60);
        expect(newProposal?.terms.sharedResearch).toBe(true);
    });
});

describe('cleanupExpiredProposals', () => {
    it('marks pending proposals past expiresAt as expired', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);
        state.currentDate = addDays(proposal.expiresAt, 1);

        cleanupExpiredProposals(state);
        expect(proposal.status).toBe('expired');
    });
});

describe('expireProposalsByRespondDeadline', () => {
    it('expires pending deals when wall-clock respond deadline passes even if game date has not moved', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const frozenDate = new Date(state.currentDate);
        const proposal = createProposal(fromId, toId, 'alliance', {}, state, Date.now() - 60_000);
        expect(proposal.respondDeadlineAt).toBeLessThanOrEqual(Date.now());
        expect(state.currentDate.getTime()).toBe(frozenDate.getTime());

        const expired = expireProposalsByRespondDeadline(state, Date.now());
        expect(expired).toBe(true);
        expect(proposal.status).toBe('expired');
        expect(hasPendingProposalsInvolvingHumans(state, [
            { playerId: 'p1', companyId: fromId, isAI: false },
            { playerId: 'p2', companyId: toId, isAI: false }
        ])).toBe(false);
    });

    it('does not expire deals still within the wall-clock window', () => {
        const state = gameStateForProposals();
        state.companies.set('company-a', minimalCompany({ id: 'company-a' }));
        state.companies.set('company-b', minimalCompany({ id: 'company-b' }));
        const proposal = createProposal('company-a', 'company-b', 'alliance', {}, state, Date.now());
        expect(expireProposalsByRespondDeadline(state, Date.now())).toBe(false);
        expect(proposal.status).toBe('pending');
    });
});

describe('pruneOldProposals', () => {
    it('removes old resolved proposals from map', () => {
        const state = gameStateForProposals();
        const fromId = 'company-a';
        const toId = 'company-b';
        state.companies.set(fromId, minimalCompany({ id: fromId }));
        state.companies.set(toId, minimalCompany({ id: toId }));
        const proposal = createProposal(fromId, toId, 'alliance', {}, state);
        respondToProposal(proposal.id, 'decline', state);
        state.currentDate = new Date();
        proposal.createdAt = addDays(state.currentDate, -100);

        pruneOldProposals(state);
        expect(state.proposals.has(proposal.id)).toBe(false);
    });
});

describe('hasPendingProposalsInvolvingHumans', () => {
    it('returns false when no human companies', () => {
        const state = gameStateForProposals();
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
        const proposal = createProposal('c1', 'c1', 'alliance', {}, state);
        state.proposals.set(proposal.id, proposal);
        const players = [{ playerId: 'p1', companyId: 'c1', isAI: true }];
        expect(hasPendingProposalsInvolvingHumans(state, players)).toBe(false);
    });

    it('returns true when human has pending proposal', () => {
        const state = gameStateForProposals();
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
        state.companies.set('c2', minimalCompany({ id: 'c2', founderId: 'p2' }));
        createProposal('c1', 'c2', 'alliance', {}, state);
        const players = [
            { playerId: 'p1', companyId: 'c1', isAI: false },
            { playerId: 'p2', companyId: 'c2', isAI: false }
        ];
        expect(hasPendingProposalsInvolvingHumans(state, players)).toBe(true);
    });

    it('resolves human company via founderId when companyId omitted', () => {
        const state = gameStateForProposals();
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'human-p1' }));
        state.companies.set('c2', minimalCompany({ id: 'c2', founderId: 'p2' }));
        createProposal('c1', 'c2', 'alliance', {}, state);
        const players = [{ playerId: 'human-p1', isAI: false }];
        expect(hasPendingProposalsInvolvingHumans(state, players)).toBe(true);
    });
});
