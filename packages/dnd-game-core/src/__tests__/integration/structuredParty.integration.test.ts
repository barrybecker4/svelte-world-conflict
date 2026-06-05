import { describe, expect, it } from 'vitest';
import { ravineTwoPcGame } from '../helpers/gameFixtures';
import { actionMessage, emptyBeatPlan, emptyBookkeepingDiff } from '../helpers/structuredInputs';
import { layoutFromPartition } from '../../party/partyLayoutFromText';
import {
    applyStructuredBeatPlanPhase,
    applyStructuredBookkeepingPhase,
    applyStructuredMovementPhase,
    applyStructuredServerBeat,
    prepareBeatPlanForServer
} from '../../turn/server/applyStructuredServerBeat';

describe('structured party integration', () => {
    const splitBeatPlan = () =>
        emptyBeatPlan({
            partyLayout: {
                split: {
                    groups: [
                        { sheetIds: ['0'], actionText: 'Bar goes east' },
                        { sheetIds: ['1'], actionText: 'Withers goes west' }
                    ]
                }
            }
        });

    const splitBatch = () => [actionMessage('Bar goes east while Withers goes west')];

    it('splits party on beat plan then regroups via authorized bookkeeping', async () => {
        const game = ravineTwoPcGame();

        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        expect(beat.partyResult.changed).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);

        const regroupPlan = emptyBeatPlan({ partyLayout: { regroup: true } });
        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({ partyRegroup: true }),
            beatPlan: regroupPlan,
            presentSlots: [0, 1],
            threadId: game.dnd.party!.groups[0]!.threadId,
            partyRegrouped: beat.partyResult.regrouped,
            narrative: 'The party regroups.',
            playerTurns: 'We meet back up'
        });
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('assigns distinct thread ids and follow-up turns when splitting', () => {
        const game = ravineTwoPcGame();
        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });

        expect(beat.partyResult.split).toEqual({ groups: [[0], [1]] });
        expect(beat.partyResult.followUpTurns).toHaveLength(2);
        const threadIds = game.dnd.party!.groups.map((g) => g.threadId);
        expect(new Set(threadIds).size).toBe(2);
        for (const turn of beat.partyResult.followUpTurns) {
            expect(turn.messages).toHaveLength(1);
            expect(turn.messages[0]!.internal).toBe(true);
        }
        expect(game.dnd.chatTail.some((m) => m.kind === 'system' && /split off/i.test(m.text))).toBe(
            true
        );
    });

    it('does not split when the player action is a solo door skill', () => {
        const game = ravineTwoPcGame();
        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: emptyBeatPlan({
                rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 12 }],
                partyLayout: {
                    split: {
                        groups: [
                            { sheetIds: ['0'], actionText: 'Bar picks the lock' },
                            { sheetIds: ['1'], actionText: 'Withers waits in the chamber' }
                        ]
                    }
                }
            }),
            userBatch: [actionMessage('Pick the lock on the east door')],
            presentSlots: [0, 1]
        });

        expect(beat.partyResult.changed).toBe(false);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('regroups when beat plan sets regroup during the beat plan phase', () => {
        const game = ravineTwoPcGame();
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);

        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: emptyBeatPlan({ partyLayout: { regroup: true } }),
            userBatch: [actionMessage('Head east and rejoin Bar', 1, game.dnd.party!.groups[1]!.threadId)],
            presentSlots: [1, 0]
        });

        expect(beat.partyResult.regrouped).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('regroups from OOC beat plan during the beat plan phase', () => {
        const game = ravineTwoPcGame();
        game.dnd.sheets['0']!.name = 'Fifi';
        game.dnd.sheets['1']!.name = 'Bar';
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);

        const beat = applyStructuredBeatPlanPhase({
            game,
            beatPlan: emptyBeatPlan({ partyLayout: { regroup: true } }),
            userBatch: [
                {
                    id: 'msg-ooc-regroup',
                    t: Date.now(),
                    authorSlot: 1,
                    kind: 'ooc',
                    text: 'Regroup with fifi. Ask her about the freed prisoner',
                    threadId: game.dnd.party!.groups[1]!.threadId
                }
            ],
            presentSlots: [1],
            oocOnlyBeat: true
        });

        expect(beat.partyResult.regrouped).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(1);
    });

    it('enriches beat plan with regroup when movement targets another split group room', () => {
        const game = ravineTwoPcGame();
        applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        game.dnd.explorationMap!.positions['0'] = 'twisted-grove';
        game.dnd.explorationMap!.positions['1'] = 'ravine-stairs';

        const plan = prepareBeatPlanForServer(
            game,
            emptyBeatPlan({ movement: { destinationRoomId: 'twisted-grove' } }),
            { anchorSlot: 1, presentSlots: [1], userBatch: [] }
        );

        expect(plan.partyLayout?.regroup).toBe(true);
    });

    it('auto-regroups when movement brings split groups to the same room', async () => {
        const game = ravineTwoPcGame();
        applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        game.dnd.explorationMap!.positions['0'] = 'twisted-grove';
        game.dnd.explorationMap!.positions['1'] = 'ravine-stairs';

        await applyStructuredMovementPhase({
            game,
            beatPlan: emptyBeatPlan({ movement: { steps: ['e'] } }),
            presentSlots: [1]
        });

        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.explorationMap!.positions['0']).toBe('twisted-grove');
        expect(game.dnd.explorationMap!.positions['1']).toBe('twisted-grove');
    });

    it('strips unauthorized partyRegroup during bookkeeping', async () => {
        const game = ravineTwoPcGame();
        applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        const threadId = game.dnd.party!.groups[0]!.threadId;

        const result = await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({ partyRegroup: true }),
            beatPlan: emptyBeatPlan(),
            presentSlots: [0, 1],
            threadId,
            playerTurns: 'We regroup at the fork.'
        });

        expect(result.policyStats.strippedPartyRegroup).toBe(true);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });

    it('merges exploration knowledge on authorized regroup bookkeeping', async () => {
        const game = ravineTwoPcGame();
        applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        const threadId = game.dnd.party!.groups[0]!.threadId;

        await applyStructuredMovementPhase({
            game,
            beatPlan: emptyBeatPlan({ movement: { steps: ['e'] } }),
            presentSlots: [0]
        });
        await applyStructuredMovementPhase({
            game,
            beatPlan: emptyBeatPlan({ movement: { steps: ['w'] } }),
            presentSlots: [1]
        });
        expect(game.dnd.explorationMap!.positions['0']).toBe('twisted-grove');
        expect(game.dnd.explorationMap!.positions['1']).toBe('old-road');

        await applyStructuredBookkeepingPhase({
            game,
            diff: emptyBookkeepingDiff({ partyRegroup: true }),
            beatPlan: emptyBeatPlan({ partyLayout: { regroup: true } }),
            presentSlots: [0, 1],
            threadId,
            narrative: 'The party reunites.',
            playerTurns: 'We meet back up'
        });

        const map = game.dnd.explorationMap!;
        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(map.exploredBySlot['0']).toEqual(
            expect.arrayContaining(['twisted-grove', 'old-road'])
        );
        expect(map.exploredBySlot['1']).toEqual(
            expect.arrayContaining(['twisted-grove', 'old-road'])
        );
    });

    it('regroups via full server beat after a prior split', async () => {
        const game = ravineTwoPcGame();
        applyStructuredBeatPlanPhase({
            game,
            beatPlan: splitBeatPlan(),
            userBatch: splitBatch(),
            presentSlots: [0, 1]
        });
        game.dnd.party = layoutFromPartition([0, 1], [[0], [1]]);

        await applyStructuredServerBeat({
            game,
            beatPlan: emptyBeatPlan({ partyLayout: { regroup: true } }),
            bookkeepingDiff: emptyBookkeepingDiff({ partyRegroup: true }),
            presentSlots: [0, 1],
            userBatch: [actionMessage('We regroup at the stairs', 0, 'main')]
        });

        expect(game.dnd.party!.groups).toHaveLength(1);
        expect(game.dnd.chatTail.some((m) => m.kind === 'system' && /regroup/i.test(m.text))).toBe(
            true
        );
    });

    it('rejects full server beat when split produces per-thread follow-up turns', async () => {
        const game = ravineTwoPcGame();
        await expect(
            applyStructuredServerBeat({
                game,
                beatPlan: splitBeatPlan(),
                bookkeepingDiff: emptyBookkeepingDiff(),
                userBatch: splitBatch(),
                presentSlots: [0, 1]
            })
        ).rejects.toThrow(/party split follow-up turns/i);
        expect(game.dnd.party!.groups).toHaveLength(2);
    });
});
