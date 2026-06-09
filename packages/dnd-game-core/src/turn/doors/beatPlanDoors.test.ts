import { describe, it, expect } from 'vitest';
import type { GameRecord, Scenario } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import {
    ensureCampaignLevelsState,
    ensureLevelGenerated,
    projectActiveBlueprintMap,
    switchActiveLevel
} from '../../level/levelState';
import { applyDoorStatesFromBeatPlan } from './applyDoorStatesFromBeatPlan';
import {
    applyBeatPlanDoorsAtMovement,
    checkRollsAllowDoorApply,
    mergeBeatPlanDoorStatesIntoPlan,
    shouldDeferBeatPlanDoorApply
} from './beatPlanDoors';
import { validateAndResolveMovement } from '../apply/applyPlayerBeatPlan';
import { listCompassNavSlotsForRoom, listRoomExitsForSlot } from '../../map/view/format/roomExits';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import type { ResolvedRoll } from '../../dice/resolveRolls';

function cryptGameAtSealedDoors(): GameRecord {
    const game: GameRecord = {
        gameId: 'crypt-door-sync',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'crypt-of-the-ember-king',
            sheets: { '0': createStarterSheet(0, 'Barry', 'Rogue', 'Human') },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        }
    };
    const scenario = {
        id: 'crypt-of-the-ember-king',
        useBlueprintLevels: true,
        startingLevelId: 'crypt_l1'
    } as Scenario;
    ensureCampaignLevelsState(game, scenario, [0], 'a');
    game.dnd.campaignLevels!.activeLevelId = 'crypt_l1';
    ensureLevelGenerated(game, scenario, 'crypt_l1', [0], undefined, 'a');
    projectActiveBlueprintMap(game, [0], { '0': 'sealed-doors' });
    return game;
}

function guardianHallConnectionOpen(game: GameRecord): boolean | undefined {
    return game.dnd.explorationMap!.connections.find(
        (c) =>
            (c.from === 'sealed-doors' && c.to === 'guardian-hall') ||
            (c.from === 'guardian-hall' && c.to === 'sealed-doors')
    )?.doorOpen;
}

describe('mergeBeatPlanDoorStatesIntoPlan', () => {
    it('injects doorStates after a successful check with one blocked exit', () => {
        const game = cryptGameAtSealedDoors();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }]
        };
        const resolved: ResolvedRoll[] = [
            {
                id: 'lock',
                label: 'Pick lock',
                kind: 'check',
                modifier: 5,
                total: 18,
                success: true
            }
        ];
        const { plan: merged, injected } = mergeBeatPlanDoorStatesIntoPlan(game, plan, 0, resolved);
        expect(injected).toEqual([
            { from: 'sealed-doors', to: 'guardian-hall', open: true }
        ]);
        expect(merged.doorStates).toEqual(injected);
    });

    it('does not infer a door open from a successful check when the beat also moves', () => {
        const game = cryptGameAtSealedDoors();
        const sunlessScenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'ravine_approach'
        } as Scenario;
        switchActiveLevel(game, sunlessScenario, 'town_oakhurst', [0], 'market-square');
        const plan: PlayerBeatPlan = {
            movement: { destinationRoomId: 'town-gate' },
            rolls: [
                { id: 'perc', label: 'Notice gate', kind: 'check', sheetId: '0', dc: 10 }
            ]
        };
        const resolved: ResolvedRoll[] = [
            {
                id: 'perc',
                label: 'Notice gate',
                kind: 'check',
                modifier: 2,
                total: 14,
                success: true
            }
        ];
        const { injected } = mergeBeatPlanDoorStatesIntoPlan(game, plan, 0, resolved);
        expect(injected).toEqual([]);
    });

    it('does not inject doorStates when the check fails', () => {
        const game = cryptGameAtSealedDoors();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }]
        };
        const resolved: ResolvedRoll[] = [
            {
                id: 'lock',
                label: 'Pick lock',
                kind: 'check',
                modifier: 5,
                total: 8,
                success: false
            }
        ];
        const { injected } = mergeBeatPlanDoorStatesIntoPlan(game, plan, 0, resolved);
        expect(injected).toEqual([]);
    });
});

describe('roll-gated door apply', () => {
    it('defers beat-plan door apply when check rolls are planned', () => {
        const game = cryptGameAtSealedDoors();
        const plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }],
            doorStates: [{ from: 'sealed-doors', to: 'guardian-hall', open: true }]
        };
        expect(shouldDeferBeatPlanDoorApply(game, plan, 0)).toBe(true);
    });

    it('opens sealed-doors after successful check in movement phase flow', () => {
        const game = cryptGameAtSealedDoors();
        let plan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }]
        };
        const resolved: ResolvedRoll[] = [
            {
                id: 'lock',
                label: 'Pick lock',
                kind: 'check',
                modifier: 5,
                total: 18,
                success: true
            }
        ];
        const mergeResult = mergeBeatPlanDoorStatesIntoPlan(game, plan, 0, resolved);
        plan = mergeResult.plan;
        expect(checkRollsAllowDoorApply(plan, resolved)).toBe(true);
        expect(applyDoorStatesFromBeatPlan(game, plan, [0])).toBe(true);
        expect(guardianHallConnectionOpen(game)).toBe(true);
        expect(game.dnd.explorationMap!.positions['0']).toBe('sealed-doors');

        const southExit = listRoomExitsForSlot(game, 0).find((e) => e.roomId === 'guardian-hall');
        expect(southExit?.blocked).toBe(false);
    });
});

describe('crypt two-beat travel flow', () => {
    it('rejects destinationRoomId to guardian-hall while sealed door is closed', () => {
        const game = cryptGameAtSealedDoors();
        const plan: PlayerBeatPlan = {
            movement: { destinationRoomId: 'guardian-hall' },
            rolls: []
        };
        const doorResult = applyBeatPlanDoorsAtMovement(game, plan, 0, [0], []);
        expect(guardianHallConnectionOpen(game)).toBe(false);
        const travel = validateAndResolveMovement(game, doorResult.beatPlan, [0]);
        expect(travel.resolution.status).toBe('rejected');
        if (travel.resolution.status === 'rejected') {
            expect(travel.resolution.reason).toBe('closed_door');
        }
        expect(game.dnd.explorationMap!.positions['0']).toBe('sealed-doors');
    });

    it('lock pick opens exit then destinationRoomId moves party to guardian-hall', () => {
        const game = cryptGameAtSealedDoors();

        const lockPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'lock', label: 'Pick lock', kind: 'check', sheetId: '0', dc: 10 }]
        };
        const lockResolved: ResolvedRoll[] = [
            {
                id: 'lock',
                label: 'Pick lock',
                kind: 'check',
                modifier: 5,
                total: 15,
                success: true
            }
        ];
        const lockMerge = mergeBeatPlanDoorStatesIntoPlan(game, lockPlan, 0, lockResolved);
        applyDoorStatesFromBeatPlan(game, lockMerge.plan, [0]);
        expect(guardianHallConnectionOpen(game)).toBe(true);
        expect(game.dnd.explorationMap!.positions['0']).toBe('sealed-doors');

        const travelPlan: PlayerBeatPlan = {
            movement: { destinationRoomId: 'guardian-hall' },
            rolls: []
        };
        const travel = validateAndResolveMovement(game, travelPlan, [0]);
        expect(travel.resolution.status).toBe('accepted');
        if (travel.resolution.status === 'accepted') {
            expect(travel.resolution.toRoomId).toBe('guardian-hall');
        }
    });
});

describe('mirrored map variant compass nav at sealed-doors', () => {
    function cryptGameAtSealedDoorsVariant(variantId: string): GameRecord {
        const game = cryptGameAtSealedDoors();
        const scenario = {
            id: 'crypt-of-the-ember-king',
            useBlueprintLevels: true,
            startingLevelId: 'crypt_l1'
        } as Scenario;
        ensureCampaignLevelsState(game, scenario, [0], variantId);
        game.dnd.campaignLevels!.activeLevelId = 'crypt_l1';
        ensureLevelGenerated(game, scenario, 'crypt_l1', [0], undefined, variantId);
        projectActiveBlueprintMap(game, [0], { '0': 'sealed-doors' });
        return game;
    }

    it('lists guardian-hall on layout-matched compass in mirrored variants c and d', () => {
        for (const variantId of ['c', 'd']) {
            const game = cryptGameAtSealedDoorsVariant(variantId);
            const exits = listRoomExitsForSlot(game, 0).filter((e) => e.roomId === 'guardian-hall');
            expect(exits).toHaveLength(1);
            expect(exits[0]?.blocked).toBe(true);
            const slot = listCompassNavSlotsForRoom(game, 'sealed-doors').find(
                (s) => s.exits[0]?.roomId === 'guardian-hall'
            );
            expect(slot?.status).toBe('blocked');
            expect(slot?.direction).toBe(exits[0]?.direction);
        }
    });

    it('opens layout-matched exit after doorStates in mirrored variants', () => {
        const game = cryptGameAtSealedDoorsVariant('c');
        const before = listRoomExitsForSlot(game, 0).find((e) => e.roomId === 'guardian-hall');
        applyDoorStatesFromBeatPlan(
            game,
            {
                movement: { status: 'none' },
                rolls: [],
                doorStates: [{ from: 'sealed-doors', to: 'guardian-hall', open: true }]
            },
            [0]
        );
        const slot = listCompassNavSlotsForRoom(game, 'sealed-doors').find(
            (s) => s.exits[0]?.roomId === 'guardian-hall'
        );
        expect(slot?.direction).toBe(before?.direction);
        expect(slot?.status).toBe('open');
        expect(slot?.exits[0]?.blocked).toBe(false);
    });
});
