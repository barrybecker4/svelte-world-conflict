import { describe, expect, it } from 'vitest';
import {
    applyDeterministicObjectiveReveal,
    inferObjectiveRevealFromNarrative,
    inferObjectiveRevealFromTurnContext,
    inferObjectiveUpdatesFromOocAsk,
    isOocObjectiveRequest,
    narrativeIntroducesObjective,
    repairMissingObjectiveReveal
} from './objectiveBookkeeping';
import { applyObjectiveUpdate, createInitialObjectiveProgress } from '../scenario/objectiveProgress';
import { getScenarioById } from '../scenario/scenarios';
import type { GameRecord } from '../types';

describe('objectiveBookkeeping', () => {
    const scenario = getScenarioById('sunless-citadel')!;

    it('detects primary objective introduction from narrative', () => {
        const narrative =
            'Our specific objective is to retrieve the stolen sapling and return it to its rightful place in the grove above.';
        expect(narrativeIntroducesObjective(narrative, scenario.primaryObjective)).toBe(true);
        expect(
            inferObjectiveRevealFromNarrative(
                narrative,
                scenario,
                createInitialObjectiveProgress()
            )
        ).toBe('recover-sapling');
    });

    it('does not reveal already-known objectives', () => {
        const narrative = 'Aria reminds everyone to stay alert on the ravine stairs.';
        const progress = createInitialObjectiveProgress();
        progress.revealedObjectiveIds = ['recover-sapling'];
        expect(inferObjectiveRevealFromNarrative(narrative, scenario, progress)).toBeUndefined();
    });

    it('repairs missing objectiveReveal in bookkeeping diff', () => {
        const narrative =
            'Aria explains that the party must recover the stolen sapling from the citadel and return it to the grove above.';
        const repaired = repairMissingObjectiveReveal(
            { deltas: [], events: [] },
            narrative,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(repaired.objectiveUpdate?.objectiveReveal).toBe('recover-sapling');
    });

    it('repairs invalid objectiveReveal id from bookkeeping diff', () => {
        const narrative =
            'Aria explains that the party must recover the stolen sapling from the citadel and return it to the grove above.';
        const repaired = repairMissingObjectiveReveal(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { objectiveReveal: 'Recover the stolen sapling' }
            },
            narrative,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(repaired.objectiveUpdate?.objectiveReveal).toBe('recover-sapling');
    });

    it('detects Belak sapling briefing', () => {
        const narrative =
            'To undo the harm done, you must retrieve the sapling taken from the surface world. It holds the key to restoring the natural balance.';
        expect(inferObjectiveRevealFromNarrative(narrative, scenario, createInitialObjectiveProgress())).toBe(
            'recover-sapling'
        );
    });

    it('OOC sapling ask reveals recover-sapling instead of a chat-line custom objective', () => {
        const playerTurns =
            '[Bar (Human Fighter, slot 0) / ooc] Can you add the sapling objective based on dialog with Belak?';
        const updates = inferObjectiveUpdatesFromOocAsk(
            playerTurns,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(updates.objectiveRevealIds).toContain('recover-sapling');
        expect(updates.customObjectivesAdd).toHaveLength(0);
    });

    it('reveals recover-sapling from bard + player sapling turn context', () => {
        const priorContext =
            'The bard says retrieving the sapling from the Sunless Citadel could restore balance to the land.';
        const playerTurns =
            '[Bari / speech] I heard there is a sapling in the depths that once brought to the surface would restore balance';
        const narrative =
            'The bard agrees that bringing the legendary sapling back to the surface could help restore balance.';
        expect(
            inferObjectiveRevealFromTurnContext(narrative, scenario, createInitialObjectiveProgress(), {
                playerTurns,
                priorContext
            })
        ).toBe('recover-sapling');
    });

    it('OOC add objective given dialog uses recent chat not a custom chat-line title', () => {
        const priorContext =
            'Bari heard about the sapling in the Sunless Citadel that would restore balance.';
        const playerTurns = '[Bari / ooc] add objective given dialog';
        const updates = inferObjectiveUpdatesFromOocAsk(
            playerTurns,
            scenario,
            createInitialObjectiveProgress(),
            priorContext
        );
        expect(updates.objectiveRevealIds).toContain('recover-sapling');
        expect(updates.customObjectivesAdd).toHaveLength(0);
    });

    it('applyDeterministicObjectiveReveal mutates game state', () => {
        const game = {
            dnd: {
                scenarioId: 'sunless-citadel',
                objectiveProgress: createInitialObjectiveProgress(),
                sheets: {},
                chatTail: []
            }
        } as unknown as GameRecord;
        const id = applyDeterministicObjectiveReveal(game, scenario, {
            narrative: 'You must retrieve the sapling from the citadel depths.',
            playerTurns: '',
            priorContext: ''
        });
        expect(id).toBe('recover-sapling');
        expect(game.dnd.objectiveProgress?.revealedObjectiveIds).toContain('recover-sapling');
    });

    it('repairs OOC beat when bookkeeping added a garbage custom objective', () => {
        const playerTurns =
            '[Bar (Human Fighter, slot 0) / ooc] Can you add the sapling objective based on dialog with Belak?';
        const priorContext =
            'Kaelith said you must retrieve the sapling from the fungal grove.';
        const repaired = repairMissingObjectiveReveal(
            {
                deltas: [],
                events: [],
                objectiveUpdate: {
                    customObjectivesAdd: [
                        {
                            id: 'bar-human-fighter-slot-0-ooc-can-you-add-the-sapling-objective',
                            title: playerTurns,
                            description: playerTurns
                        }
                    ]
                }
            },
            'OOC: The PRIMARY objective is now "recover-sapling".',
            scenario,
            createInitialObjectiveProgress(),
            { playerTurns, oocOnlyBeat: true, priorContext }
        );
        expect(repaired.objectiveUpdate?.objectiveReveal).toBe('recover-sapling');
        expect(repaired.objectiveUpdate?.customObjectivesAdd ?? []).toHaveLength(0);
    });

    it('repairs invalid objectiveRevealIds from bookkeeping diff', () => {
        const narrative =
            'Kaelith says your objective is to retrieve the sapling from the fungal grove deep in the citadel.';
        const repaired = repairMissingObjectiveReveal(
            {
                deltas: [],
                events: [],
                objectiveUpdate: { objectiveRevealIds: ['Retrieve the sapling'] }
            },
            narrative,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(repaired.objectiveUpdate?.objectiveReveal).toBe('recover-sapling');
    });

    it('detects OOC objective requests', () => {
        expect(
            isOocObjectiveRequest(
                '[Bar / ooc] Add objectives like "navigate treacherous tunnels and avoid deadly traps".'
            )
        ).toBe(true);
    });

    it('reveals predefined objective from OOC ask when matched', () => {
        const playerTurns =
            '[Bar / ooc] Add objectives like "recover the stolen sapling from the citadel".';
        const updates = inferObjectiveUpdatesFromOocAsk(
            playerTurns,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(updates.objectiveRevealIds).toContain('recover-sapling');
    });

    it('creates custom objectives from unmatched OOC phrases', () => {
        const playerTurns =
            '[Bar / ooc] Add objectives like "navigate treacherous tunnels and avoid deadly traps" and "use potion to resist fungal spore effects".';
        const updates = inferObjectiveUpdatesFromOocAsk(
            playerTurns,
            scenario,
            createInitialObjectiveProgress()
        );
        expect(updates.customObjectivesAdd).toHaveLength(2);
        expect(updates.customObjectivesAdd[0]?.title).toContain('navigate treacherous tunnels');
        expect(updates.customObjectivesAdd[1]?.title).toContain('fungal spore');
    });

    it('repairs OOC objective ask into bookkeeping diff', () => {
        const playerTurns =
            '[Bar / ooc] Add objectives like "navigate treacherous tunnels and avoid deadly traps" and "use potion to resist fungal spore effects".';
        const repaired = repairMissingObjectiveReveal(
            { deltas: [], events: [] },
            'Done — those objectives are now on your tracker.',
            scenario,
            createInitialObjectiveProgress(),
            { playerTurns, oocOnlyBeat: true }
        );
        expect(repaired.objectiveUpdate?.customObjectivesAdd).toHaveLength(2);
    });

    it('applies custom objectives to progress', () => {
        const progress = createInitialObjectiveProgress();
        const next = applyObjectiveUpdate(progress, scenario, {
            customObjectivesAdd: [
                {
                    id: 'navigate-treacherous-tunnels',
                    title: 'Navigate treacherous tunnels',
                    description: 'Navigate treacherous tunnels and avoid deadly traps'
                }
            ]
        });
        expect(next.customObjectives).toHaveLength(1);
        expect(next.revealedObjectiveIds).toContain('navigate-treacherous-tunnels');
    });
});
