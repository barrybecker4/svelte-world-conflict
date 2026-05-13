import { describe, it, expect } from 'vitest';
import { resolveWho, dispatchGameEvents } from './engine';
import type { EventContext } from './engine';
import type { GameRecord, NomicGameState } from '$lib/game/types';
import { playerIdFromSlot } from '$lib/game/types';

function makeRecord(overrides: Partial<NomicGameState> = {}): GameRecord {
    const p0 = {
        id: playerIdFromSlot(0),
        slotIndex: 0,
        name: 'A',
        color: '#fff',
        score: 3,
        cannotEarnUntil: null
    };
    const p1 = {
        id: playerIdFromSlot(1),
        slotIndex: 1,
        name: 'B',
        color: '#000',
        score: 5,
        cannotEarnUntil: null
    };
    const nomic: NomicGameState = {
        rules: [],
        players: [p0, p1],
        turn: { turnOrder: [p0.id, p1.id], currentIndex: 0 },
        votingThreshold: 'majority',
        activeProposal: null,
        queue: [],
        lastResolvedAt: Date.now(),
        ...overrides
    };
    return {
        gameId: 'nomic-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        createdAt: Date.now(),
        lastUpdateAt: 1,
        players: nomic.players,
        nomic,
        activity: [],
        rngSeed: 42,
        rngCounter: 0
    };
}

describe('resolveWho', () => {
    it('resolves proposer', () => {
        const g = makeRecord();
        const ctx: EventContext = {
            proposerId: playerIdFromSlot(0),
            proposalId: 'p1',
            votesFor: [playerIdFromSlot(0)],
            votesAgainst: [playerIdFromSlot(1)]
        };
        expect(resolveWho({ type: 'proposer' }, g.nomic, ctx)).toEqual([playerIdFromSlot(0)]);
    });

    it('resolves pointsLeader', () => {
        const g = makeRecord();
        const ctx: EventContext = { proposerId: null, proposalId: null, votesFor: [], votesAgainst: [] };
        expect(resolveWho({ type: 'pointsLeader' }, g.nomic, ctx)).toEqual([playerIdFromSlot(1)]);
    });
});

describe('dispatchGameEvents', () => {
    it('awards points on proposalPassed to proposer', () => {
        const rec = makeRecord({
            rules: [
                {
                    id: 'r1',
                    title: 'Bonus',
                    mutable: true,
                    dsl: {
                        when: { type: 'proposalPassed' },
                        who: { type: 'proposer' },
                        then: [{ type: 'adjustPoints', delta: 2 }]
                    }
                }
            ]
        });
        const ctx: EventContext = {
            proposerId: playerIdFromSlot(0),
            proposalId: 'x',
            votesFor: [playerIdFromSlot(0)],
            votesAgainst: []
        };
        dispatchGameEvents(rec, [{ type: 'proposalPassed', proposalId: 'x' }], ctx);
        expect(rec.nomic.players[0]!.score).toBe(5);
    });

    it('respects cannotEarnUntil on earn', () => {
        const p0 = {
            id: playerIdFromSlot(0),
            slotIndex: 0,
            name: 'A',
            color: '#fff',
            score: 1,
            cannotEarnUntil: { type: 'untilProposalPasses' as const }
        };
        const p1 = {
            id: playerIdFromSlot(1),
            slotIndex: 1,
            name: 'B',
            color: '#000',
            score: 1,
            cannotEarnUntil: null as null
        };
        const rec = makeRecord({
            players: [p0, p1],
            turn: { turnOrder: [p0.id, p1.id], currentIndex: 0 },
            rules: [
                {
                    id: 'r1',
                    title: 'Try earn',
                    mutable: true,
                    dsl: {
                        when: { type: 'proposalPassed' },
                        who: { type: 'proposer' },
                        then: [{ type: 'adjustPoints', delta: 3 }]
                    }
                }
            ]
        });
        const ctx: EventContext = {
            proposerId: playerIdFromSlot(0),
            proposalId: 'x',
            votesFor: [],
            votesAgainst: []
        };
        dispatchGameEvents(rec, [{ type: 'proposalPassed', proposalId: 'x' }], ctx);
        expect(rec.nomic.players[0]!.score).toBe(1);
    });
});
