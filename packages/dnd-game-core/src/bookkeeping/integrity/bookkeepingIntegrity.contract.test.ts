import { describe, expect, it } from 'vitest';
import { citadelEntryGame, ravineGame } from '../../__tests__/helpers/gameFixtures';
import { emptyBeatPlan, emptyBookkeepingDiff } from '../../__tests__/helpers/structuredInputs';
import { createStarterSheet } from '../../lifecycle/phases';
import {
    applyBookkeepingIntegrity,
    buildBookkeepingIntegrityContext,
    softValidateBookkeepingDiff
} from './bookkeepingIntegrity';

describe('bookkeepingIntegrity seam contract', () => {
    it('soft-validates missing planned door then policy+apply merges door into map', async () => {
        const game = citadelEntryGame();
        const beatPlan = emptyBeatPlan({
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        });
        const ctx = buildBookkeepingIntegrityContext({
            game,
            beatPlan,
            presentSlots: [0]
        });
        const raw = emptyBookkeepingDiff();
        const warnings = softValidateBookkeepingDiff(raw, ctx);
        expect(warnings.some(w => w.code === 'door_state_planned_not_in_diff')).toBe(true);

        const result = await applyBookkeepingIntegrity({
            game,
            diff: raw,
            ctx,
            threadId: 'main'
        });
        expect(result.policyStats.mergedBeatPlanDoorStates).toBeGreaterThanOrEqual(1);
        expect(result.appliedDiff.mapUpdate?.doorStates).toEqual([
            { from: 'entry-chamber', to: 'trapped-corridor', open: true }
        ]);
        const conn = game.dnd.explorationMap?.connections.find(
            c =>
                (c.from === 'entry-chamber' && c.to === 'trapped-corridor') ||
                (c.from === 'trapped-corridor' && c.to === 'entry-chamber')
        );
        expect(conn?.doorOpen).toBe(true);
    });

    it('strips unauthorized spell slot uses from bookkeeping deltas', async () => {
        const game = ravineGame();
        const sheet = createStarterSheet(0, 'Bar', 'Wizard', 'Human');
        sheet.spellSlots = { byLevel: { '1': { max: 2, used: 0 } } };
        game.dnd.sheets['0'] = sheet;
        const ctx = buildBookkeepingIntegrityContext({
            game,
            beatPlan: emptyBeatPlan(),
            presentSlots: [0]
        });
        const result = await applyBookkeepingIntegrity({
            game,
            diff: emptyBookkeepingDiff({
                deltas: [{ sheetId: '0', spellSlotUse: { level: 1, count: 1 } }]
            }),
            ctx,
            threadId: 'main'
        });
        expect(result.policyStats.strippedSpellSlotUses).toBeGreaterThan(0);
        expect(game.dnd.sheets['0']?.spellSlots?.byLevel?.['1']?.used).toBe(0);
    });

    it('applies hp delta through integrity apply', async () => {
        const game = ravineGame();
        const max = game.dnd.sheets['0']!.hp.max;
        const ctx = buildBookkeepingIntegrityContext({
            game,
            beatPlan: emptyBeatPlan(),
            presentSlots: [0]
        });
        await applyBookkeepingIntegrity({
            game,
            diff: emptyBookkeepingDiff({
                deltas: [{ sheetId: '0', hp: { current: max - 3 } }]
            }),
            ctx,
            threadId: 'main'
        });
        expect(game.dnd.sheets['0']!.hp.current).toBe(max - 3);
    });

    it('strips map discover on OOC beats', async () => {
        const game = ravineGame();
        const beforeLocations = Object.keys(game.dnd.explorationMap?.locations ?? {}).length;
        const ctx = buildBookkeepingIntegrityContext({
            game,
            beatPlan: emptyBeatPlan(),
            presentSlots: [0],
            oocOnlyBeat: true
        });
        await applyBookkeepingIntegrity({
            game,
            diff: emptyBookkeepingDiff({
                mapUpdate: {
                    discover: [
                        {
                            id: 'side-alcove',
                            label: 'Side Alcove',
                            connectFrom: 'ravine-stairs',
                            connectDirection: 'e'
                        }
                    ]
                }
            }),
            ctx,
            threadId: 'main'
        });
        expect(Object.keys(game.dnd.explorationMap?.locations ?? {}).length).toBe(beforeLocations);
        expect(game.dnd.explorationMap?.locations['side-alcove']).toBeUndefined();
    });
});
