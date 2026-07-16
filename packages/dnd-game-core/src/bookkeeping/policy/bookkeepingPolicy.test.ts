import { describe, expect, it } from 'vitest';
import type { BookkeepingDiff } from '../schema';
import { enforceBookkeepingPolicy } from './bookkeepingPolicy';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { GameRecord } from '../../types';
import { createStarterSheet } from '../../lifecycle/phases';
import { ensureCampaignLevelsState } from '../../level/levelState';
import { citadelEntryGame } from '../../__tests__/helpers/gameFixtures';

function minimalGame(): GameRecord {
    const sheet = createStarterSheet(0, 'Bari', 'Fighter', 'Human');
    sheet.spellSlots = {
        byLevel: {
            '1': { max: 2, used: 0 },
            '2': { max: 1, used: 0 }
        }
    };
    sheet.spells = [{ id: 'magic-missile', name: 'Magic Missile', level: 1, prepared: true }];
    return {
        gameId: 'policy-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [],
        createdAt: Date.now(),
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: { '0': sheet },
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: [],
            campaignLevels: {
                mode: 'blueprint',
                activeLevelId: 'ravine_approach',
                levelsById: {}
            }
        }
    };
}

describe('enforceBookkeepingPolicy', () => {
    it('strips spellSlotUse not authorized by beat plan', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.deltas[0]?.spellSlotUse).toBeUndefined();
        expect(stats.strippedSpellSlotUses).toBe(1);
    });

    it('keeps spellSlotUse when beat plan lists spellCast', () => {
        const diff: BookkeepingDiff = {
            deltas: [{ sheetId: '0', spellSlotUse: { level: 1 } }],
            events: []
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.deltas[0]?.spellSlotUse).toEqual({ level: 1 });
        expect(stats.strippedSpellSlotUses).toBe(0);
    });

    it('injects spellSlotUse when beat plan lists spellCast but bookkeeping omitted it', () => {
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '0', spellLevel: 1 }]
        };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.deltas).toEqual([{ sheetId: '0', spellSlotUse: { level: 1, count: 1 } }]);
        expect(stats.mergedBeatPlanSpellSlotUses).toBe(1);
    });

    it('injects spellSlotUse for sheet id 1 using resolved sheet key', () => {
        const game = minimalGame();
        const sheet = createStarterSheet(1, 'Fifi', 'Wizard', 'Human');
        sheet.spellSlots = { byLevel: { '1': { max: 2, used: 0 } } };
        sheet.spells = [{ id: 'magic-missile', name: 'Magic Missile', level: 1, prepared: true }];
        game.dnd.sheets = { '1': sheet };
        const diff: BookkeepingDiff = { deltas: [], events: [] };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            spellCasts: [{ sheetId: '1', spellLevel: 1 }]
        };
        const { diff: out } = enforceBookkeepingPolicy(diff, game, beatPlan);
        expect(out.deltas[0]?.sheetId).toBe('1');
        expect(out.deltas[0]?.spellSlotUse).toEqual({ level: 1, count: 1 });
    });

    it('strips partyRegroup without beat plan authorization', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            partyRegroup: true
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.partyRegroup).toBeUndefined();
        expect(stats.strippedPartyRegroup).toBe(true);
    });

    it('strips blueprint map movement fields', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                move: [{ slot: '0', locationId: 'twisted-grove' }],
                discover: [{ id: 'new-room', label: 'New' }]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.mapUpdate?.move).toBeUndefined();
        expect(out.mapUpdate?.discover).toBeUndefined();
        expect(stats.strippedBlueprintMovement).toBe(true);
    });

    it('strips defeated entityStates when beat plan has no PC attacks or defeatedEntities', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [{ entityId: 'zombie-0', state: 'defeated' }]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.mapUpdate?.entityStates).toBeUndefined();
        expect(stats.strippedUnauthorizedDefeats).toBe(1);
    });

    it('keeps defeated entityStates when beat plan has PC attack rolls', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [{ entityId: 'zombie-0', state: 'defeated' }]
            }
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [{ id: 'a1', label: 'Attack', kind: 'attack', sheetId: '0', vsAc: 12 }]
        };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.mapUpdate?.entityStates).toEqual([{ entityId: 'zombie-0', state: 'defeated' }]);
        expect(stats.strippedUnauthorizedDefeats).toBe(0);
    });

    it('keeps blueprint monster defeats on OOC-only beats', () => {
        const game = minimalGame();
        delete game.dnd.campaignLevels;
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'citadel_l1'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0]);
        const levelState = game.dnd.campaignLevels!.levelsById[game.dnd.campaignLevels!.activeLevelId]!;
        const monsterId = 'vine-snake';
        levelState.blueprint.entities.push({
            id: monsterId,
            kind: 'monster',
            roomId: levelState.blueprint.rooms[0]!.id,
            label: 'Vine Snake',
            count: 1,
            entityId: 'snake'
        });

        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [{ entityId: monsterId, state: 'defeated' }]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, game, beatPlan, {
            oocOnlyBeat: true
        });
        expect(out.mapUpdate?.entityStates).toEqual([{ entityId: monsterId, state: 'defeated' }]);
        expect(stats.strippedUnauthorizedDefeats).toBe(0);
    });

    it('strips invented monster defeats on OOC-only beats', () => {
        const game = minimalGame();
        delete game.dnd.campaignLevels;
        const scenario = {
            id: 'sunless-citadel',
            useBlueprintLevels: true,
            startingLevelId: 'citadel_l1'
        } as import('../../types').Scenario;
        ensureCampaignLevelsState(game, scenario, [0]);
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                entityStates: [{ entityId: 'fake-monster', state: 'defeated' }]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, game, beatPlan, {
            oocOnlyBeat: true
        });
        expect(out.mapUpdate?.entityStates).toBeUndefined();
        expect(stats.strippedUnauthorizedDefeats).toBe(1);
    });

    it('converts customObjectivesAdd with scenario catalog id to objectiveRevealIds', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            objectiveUpdate: {
                customObjectivesAdd: [
                    {
                        id: 'defeat-belak',
                        title: 'Defeat Belak',
                        description: 'Confront Belak.'
                    }
                ]
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan);
        expect(out.objectiveUpdate?.objectiveRevealIds).toContain('defeat-belak');
        expect(out.objectiveUpdate?.customObjectivesAdd).toBeUndefined();
    });

    it('uses beat plan doorStates exclusively on OOC beats when beat plan lists doors', () => {
        const game = citadelEntryGame();
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            mapUpdate: {
                doorStates: [{ from: 'entry-chamber', to: 'kobold-lair', open: true }]
            }
        };
        const beatPlan: PlayerBeatPlan = {
            movement: { status: 'none' },
            rolls: [],
            doorStates: [{ from: 'entry-chamber', to: 'trapped-corridor', open: true }]
        };
        const { diff: out } = enforceBookkeepingPolicy(diff, game, beatPlan, {
            oocOnlyBeat: true,
            anchorSlot: 0
        });
        expect(out.mapUpdate?.doorStates).toEqual(beatPlan.doorStates);
    });

    it('strips all objectiveUpdate on WWIK knowledge beats', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            objectiveUpdate: {
                primaryComplete: true,
                objectiveRevealIds: ['recover-sapling']
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan, {
            oocOnlyBeat: true,
            oocKnowledgeBeat: true
        });
        expect(out.objectiveUpdate).toBeUndefined();
        expect(stats.strippedOocObjectiveCompletion).toBe(true);
    });

    it('strips primaryComplete on OOC-only beats but keeps subquest check-off', () => {
        const diff: BookkeepingDiff = {
            deltas: [],
            events: [],
            objectiveUpdate: {
                primaryComplete: true,
                subquestComplete: 'belaks-journal',
                scenarioFailed: true,
                failureConditionId: 'tpk'
            }
        };
        const beatPlan: PlayerBeatPlan = { movement: { status: 'none' }, rolls: [] };
        const { diff: out, stats } = enforceBookkeepingPolicy(diff, minimalGame(), beatPlan, {
            oocOnlyBeat: true
        });
        expect(out.objectiveUpdate?.primaryComplete).toBeUndefined();
        expect(out.objectiveUpdate?.scenarioFailed).toBeUndefined();
        expect(out.objectiveUpdate?.failureConditionId).toBeUndefined();
        expect(out.objectiveUpdate?.subquestComplete).toBe('belaks-journal');
        expect(stats.strippedOocObjectiveCompletion).toBe(true);
    });
});
