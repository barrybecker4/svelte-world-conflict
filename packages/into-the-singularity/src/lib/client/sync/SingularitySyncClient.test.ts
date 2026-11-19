import { describe, it, expect, vi } from 'vitest';
import { SingularitySyncClient } from './SingularitySyncClient';
import type { GameStateData } from '#lib/game/types.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import { minimalGameState, minimalCompany } from '#lib/game/fixtures/minimalGameStateFixture.js';
import { TimeControlImpl } from '#lib/game/time/TimeControl.js';

function makeGameState(overrides: Partial<GameStateData> = {}): GameStateData {
    return {
        actionSeq: 0,
        tickCount: 0,
        currentDate: '2025-01-01T00:00:00.000Z',
        eventLog: [],
        macroHistory: [],
        ...overrides
    } as unknown as GameStateData;
}

function advanceAction(presentation?: SingularityWireAction['presentation']): SingularityWireAction {
    return { type: 'advanceSimulation', now: Date.now(), elapsedSeconds: 1, presentation };
}

describe('SingularitySyncClient', () => {
    describe('applySnapshot', () => {
        it('sets initial state', () => {
            const client = new SingularitySyncClient();
            const state = makeGameState({ actionSeq: 5 });
            client.applySnapshot(state, 5);
            expect(client.getSnapshot().localSeq).toBe(5);
            expect(client.getSnapshot().state?.actionSeq).toBe(5);
        });

        it('fires onChange with null prev when first snapshot', () => {
            const client = new SingularitySyncClient();
            const cb = vi.fn();
            client.onStateChange(cb);
            client.applySnapshot(makeGameState(), 0);
            expect(cb).toHaveBeenCalledWith(expect.anything(), null);
        });

        it('rejects stale snapshot by seq', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState({ tickCount: 10 }), 10);
            const cb = vi.fn();
            client.onStateChange(cb);
            client.applySnapshot(makeGameState({ tickCount: 5 }), 5);
            expect(cb).not.toHaveBeenCalled();
            expect(client.getSnapshot().state?.tickCount).toBe(10);
        });
    });

    describe('applyAction', () => {
        it('returns no_state when no snapshot applied yet', () => {
            const client = new SingularitySyncClient();
            expect(client.applyAction(1, advanceAction())).toBe('no_state');
        });

        it('applies policy presentation deltas for pending votes', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState({ tickCount: 0 }), 0);

            const pending = [
                {
                    question: {
                        id: 'q1',
                        milestoneId: 'm',
                        questionText: 'Q?',
                        baseProbability: 0.5,
                        requirements: [],
                        effectsYes: [],
                        effectsNo: []
                    },
                    votes: {},
                    resolved: false,
                    deadline: new Date(Date.now() + 60_000).toISOString(),
                    voteDeadlineAt: Date.now() + 60_000
                }
            ] as unknown as import('#lib/game/types.js').GameStateData['macro']['pendingPolicyQuestions'];

            const result = client.applyAction(
                1,
                advanceAction({
                    tickCount: 1,
                    policyPauseForHumanVotes: true,
                    pendingPolicyQuestions: pending
                })
            );

            expect(result).toBe('ok');
            expect(client.getSnapshot().state?.macro?.policyPauseForHumanVotes).toBe(true);
            expect(client.getSnapshot().state?.macro?.pendingPolicyQuestions).toHaveLength(1);
        });

        it('applies advanceSimulation presentation deltas', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState({ tickCount: 0 }), 0);

            const result = client.applyAction(
                1,
                advanceAction({
                    tickCount: 1,
                    currentDate: '2025-01-02T00:00:00.000Z',
                    newEventLogEntries: [
                        {
                            id: 'e1',
                            type: 'world_event',
                            title: 'T',
                            description: 'D',
                            timestamp: '2025-01-02T00:00:00.000Z'
                        }
                    ]
                })
            );

            expect(result).toBe('ok');
            expect(client.getSnapshot().state?.tickCount).toBe(1);
            expect(client.getSnapshot().state?.eventLog).toHaveLength(1);
            expect(client.getSnapshot().localSeq).toBe(1);
        });

        it('returns gap when seq jumps', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState(), 0);
            expect(client.applyAction(2, advanceAction())).toBe('gap');
        });

        it('returns duplicate for same seq', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState(), 0);
            client.applyAction(1, advanceAction());
            expect(client.applyAction(1, advanceAction())).toBe('duplicate');
        });

        it('returns stale for lower seq', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState(), 3);
            expect(client.applyAction(2, advanceAction())).toBe('stale');
        });

        it('does not mutate state for non-simulation actions', () => {
            const client = new SingularitySyncClient();
            const state = makeGameState({ tickCount: 7 });
            client.applySnapshot(state, 0);

            const playerAction: SingularityWireAction = {
                type: 'time_vote',
                playerId: 'p1',
                data: { rate: 2 }
            };
            client.applyAction(1, playerAction);
            // tickCount unchanged (seq-tracked only for player actions)
            expect(client.getSnapshot().state?.tickCount).toBe(7);
            expect(client.getSnapshot().localSeq).toBe(1);
        });
    });

    describe('reset', () => {
        it('replaces state and seq', () => {
            const client = new SingularitySyncClient();
            client.applySnapshot(makeGameState({ tickCount: 5 }), 5);
            client.reset(makeGameState({ tickCount: 0 }), 0);
            expect(client.getSnapshot().localSeq).toBe(0);
            expect(client.getSnapshot().state?.tickCount).toBe(0);
        });

        it('preserves companies when reset receives live GameState with Map fields', () => {
            const client = new SingularitySyncClient();
            const live = minimalGameState();
            live.timeControl = new TimeControlImpl(1);
            live.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));
            client.reset(live, 0);
            const companies = client.getSnapshot().state?.companies as Record<string, unknown> | undefined;
            expect(companies && Object.keys(companies).length).toBe(1);
        });
    });
});
