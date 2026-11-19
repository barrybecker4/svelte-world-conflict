import { describe, expect, it } from 'vitest';
import {
    resolveDisplayPolicyQuestion,
    resolveModalDisplayQuestion,
    resolvePendingPolicyQuestion,
    type PolicyModalDisplayInputs
} from '../policyModalResolution';
import type { Company, GameState, MacroState, PendingPolicyQuestion, PolicyVote } from '#lib/game/types.js';

function makePending(id: string, votes: Map<string, PolicyVote> = new Map()): PendingPolicyQuestion {
    return {
        question: { id } as PendingPolicyQuestion['question'],
        votes,
        deadline: new Date(0),
        resolved: false
    };
}

function makeMacro(pendingQuestions: PendingPolicyQuestion[]): MacroState {
    return {
        pendingPolicyQuestions: pendingQuestions,
        policyDecisions: new Map()
    } as unknown as MacroState;
}

function makeCompany(founderId: string, status: Company['status'] = 'active'): Company {
    return {
        id: `co-${founderId}`,
        founderId,
        status
    } as Company;
}

function makeGameState(macro: MacroState, companies: Company[]): GameState {
    const map = new Map(companies.map(c => [c.id, c]));
    return {
        macro,
        companies: map
    } as unknown as GameState;
}

describe('policyModalResolution', () => {
    it('resolvePendingPolicyQuestion returns null when company is inactive', () => {
        const q = makePending('q1');
        const macro = makeMacro([q]);
        const inactive: PolicyModalDisplayInputs = {
            macro,
            gameState: null,
            company: makeCompany('p1', 'bankrupt'),
            playerId: 'p1',
            humanPlayerIds: new Set(['p1'])
        };
        expect(resolvePendingPolicyQuestion(inactive)).toBeNull();
    });

    it('resolveDisplayPolicyQuestion prefers the player-must-vote row', () => {
        const myRow = makePending('q1');
        const otherRow = makePending('q2');
        const macro = makeMacro([myRow, otherRow]);
        const input: PolicyModalDisplayInputs = {
            macro,
            gameState: makeGameState(macro, [makeCompany('p1'), makeCompany('p2')]),
            company: makeCompany('p1'),
            playerId: 'p1',
            humanPlayerIds: new Set(['p1', 'p2'])
        };
        expect(resolveDisplayPolicyQuestion(input)).toBe(myRow);
    });

    it('resolveDisplayPolicyQuestion falls through to first unresolved when this player already voted but others have not', () => {
        const myVote: PolicyVote = { vote: 'yes', lobbyDollars: 0 };
        const row = makePending('q1', new Map([['p1', myVote]]));
        const macro = makeMacro([row]);
        const input: PolicyModalDisplayInputs = {
            macro,
            gameState: makeGameState(macro, [makeCompany('p1'), makeCompany('p2')]),
            company: makeCompany('p1'),
            playerId: 'p1',
            humanPlayerIds: new Set(['p1', 'p2'])
        };
        expect(resolveDisplayPolicyQuestion(input)).toBe(row);
    });

    it('resolveDisplayPolicyQuestion returns null when no active human still owes a vote', () => {
        const myVote: PolicyVote = { vote: 'yes', lobbyDollars: 0 };
        const row = makePending('q1', new Map([['p1', myVote]]));
        const macro = makeMacro([row]);
        const input: PolicyModalDisplayInputs = {
            macro,
            gameState: makeGameState(macro, [makeCompany('p1')]),
            company: makeCompany('p1'),
            playerId: 'p1',
            humanPlayerIds: new Set(['p1'])
        };
        expect(resolveDisplayPolicyQuestion(input)).toBeNull();
    });

    it('resolveModalDisplayQuestion latches in-flight vote even if displayQuestion clears', () => {
        const inflight = makePending('q1');
        expect(
            resolveModalDisplayQuestion({
                voteInFlight: true,
                latchedQuestion: inflight,
                displayQuestion: null
            })
        ).toBe(inflight);
    });

    it('resolveModalDisplayQuestion falls back to displayQuestion when not in flight', () => {
        const live = makePending('q2');
        expect(
            resolveModalDisplayQuestion({
                voteInFlight: false,
                latchedQuestion: makePending('stale'),
                displayQuestion: live
            })
        ).toBe(live);
    });

    it('resolveModalDisplayQuestion returns null when neither latched nor live question is set', () => {
        expect(
            resolveModalDisplayQuestion({
                voteInFlight: true,
                latchedQuestion: null,
                displayQuestion: null
            })
        ).toBeNull();
    });
});
