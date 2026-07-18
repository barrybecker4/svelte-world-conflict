import { describe, it, expect } from 'vitest';
import { buildDmSystemPrompt, buildBookkeepingUser, buildBookkeepingSystem } from './index';
import type { GameRecord } from '@dnd/game-core/types';
import { createUnifiedPartyLayout } from '@dnd/game-core/party/partyLayout';
import type { CharacterSheet } from '@dnd/game-core/types';

describe('buildDmSystemPrompt', () => {
    it('includes turn fidelity rules', () => {
        const game: GameRecord = {
            gameId: 'dnd-prompt',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                narrativeVerbosity: 'normal',
                sheets: {
                    '0': {
                        id: 's',
                        ownerSlot: 0,
                        name: 'Barry',
                        class: 'Druid',
                        race: 'Human',
                        gender: 'Male',
                        level: 1,
                        hp: { current: 10, max: 10 },
                        ac: 12,
                        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                        savingThrows: [],
                        skills: [],
                        inventory: [],
                        spells: [],
                        spellSlots: { byLevel: {} },
                        languages: ['Common'],
                        features: [],
                        conditions: [],
                        xp: 0,
                        gold: 0,
                        notes: ''
                    }
                },
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };

        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('PLAYER TURN(S) lines are authoritative');
        expect(prompt).toContain('PLAYER CONSTRAINTS');
        expect(prompt).toContain('hands behind back');
        expect(prompt).toContain('Never contradict a turn');
        expect(prompt).toContain('One beat per turn');
        expect(prompt).toContain('TRAVELING CAST');
        expect(prompt).toContain('roster panel');
        expect(prompt).toContain('Never repeat, rephrase, or stack');
        expect(prompt).toContain('shared log every player reads');
        expect(prompt).toContain('he/him');
        expect(prompt).toContain('Barry (Human Druid L1, Male, he/him');
        expect(prompt).toContain('SPATIAL ORIENTATION');
        expect(prompt).toContain('5 feet wide');
        expect(prompt).toContain('CURRENT EXPLORATION MAP');
        expect(prompt).toContain('no locations mapped yet');
        expect(prompt).toContain('Keep bearings/exits consistent with COMPASS NAV');
        expect(prompt).toContain('SCENE CONSISTENCY');
        expect(prompt).toContain('Do not describe open sky, moon');
        expect(prompt).toContain('COMPASS NAV');
        expect(prompt).toContain('SEARCHING FOR EXITS');
    });

    it('includes medium difficulty block when game difficulty is medium', () => {
        const game: GameRecord = {
            gameId: 'dnd-medium',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 1,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                difficulty: 'medium',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('DIFFICULTY (Medium)');
        expect(prompt).toContain('no miraculous ledges');
    });

    it('includes she/her for female PCs in present block', () => {
        const game: GameRecord = {
            gameId: 'dnd-female',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {
                    '0': {
                        id: 's',
                        ownerSlot: 0,
                        name: 'Brina',
                        class: 'Cleric',
                        race: 'Dwarf',
                        gender: 'Female',
                        level: 1,
                        hp: { current: 10, max: 10 },
                        ac: 12,
                        abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
                        savingThrows: [],
                        skills: [],
                        inventory: [],
                        spells: [],
                        spellSlots: { byLevel: {} },
                        languages: ['Common'],
                        features: [],
                        conditions: [],
                        xp: 0,
                        gold: 0,
                        notes: ''
                    }
                },
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };

        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('Brina (Dwarf Cleric L1, Female, she/her');
    });

    it('excludes other groups events from prompt when split', () => {
        const sheet = (slot: number, name: string): CharacterSheet => ({
            id: `s${slot}`,
            ownerSlot: slot,
            name,
            class: 'Fighter',
            race: 'Human',
            gender: 'Male',
            level: 1,
            hp: { current: 10, max: 10 },
            ac: 12,
            abilities: { STR: 10, DEX: 10, CON: 10, INT: 10, WIS: 10, CHA: 10 },
            savingThrows: [],
            skills: [],
            inventory: [],
            spells: [],
            spellSlots: { byLevel: {} },
            languages: ['Common'],
            features: [],
            conditions: [],
            xp: 0,
            gold: 0,
            notes: ''
        });

        const game: GameRecord = {
            gameId: 'split-prompt',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 4,
            players: [
                { slotIndex: 0, name: 'P0', color: '#f00' },
                { slotIndex: 1, name: 'P1', color: '#0f0' }
            ],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: { '0': sheet(0, 'Barry'), '1': sheet(1, 'Withers') },
                log: {
                    compressedSummary: '',
                    threadSummaries: { west: 'Crypt cleared.' },
                    recentEvents: [
                        {
                            t: 1,
                            kind: 'combat',
                            text: 'Barry fights wolves on the east road',
                            actors: ['Barry'],
                            threadId: 'east'
                        },
                        {
                            t: 2,
                            kind: 'loot',
                            text: 'Withers loots the crypt',
                            actors: ['Withers'],
                            threadId: 'west'
                        }
                    ]
                },
                party: {
                    groups: [
                        {
                            id: 'g-east',
                            memberSlots: [0],
                            threadId: 'east',
                            visibleThreadIds: ['east']
                        },
                        {
                            id: 'g-west',
                            memberSlots: [1],
                            threadId: 'west',
                            visibleThreadIds: ['west']
                        }
                    ]
                },
                chatTail: []
            },
            createdAt: Date.now()
        };

        const prompt = buildDmSystemPrompt(game, [], {
            threadId: 'east',
            presentSlots: [0]
        });
        expect(prompt).toContain('Barry fights wolves');
        expect(prompt).not.toContain('Withers loots the crypt');
        expect(prompt).not.toContain('Crypt cleared.');
    });

    it('instructs DM to use SERVER ROLLS when provided', () => {
        const game: GameRecord = {
            gameId: 'dnd-dice',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('SERVER ROLLS');
        expect(prompt).not.toContain('Resolve obvious dice rolls yourself');
    });

    it('includes OOC beat guidance when oocOnlyBeat is set', () => {
        const game: GameRecord = {
            gameId: 'dnd-ooc',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, [], { threadId: 'main', presentSlots: [0], oocOnlyBeat: true });
        expect(prompt).toContain('OOC BEAT');
        expect(prompt).toContain('level advancement');
        expect(prompt).toContain('add or reveal objectives');
        expect(prompt).toContain('check off');
        expect(prompt).toContain('MAP CREATURE TOKENS');
        expect(prompt).toContain('never deny tokens');
        expect(prompt).toContain('OBJECTIVES ON PARTY TRACKER');
        expect(prompt).toContain('what objectives they know');
        expect(prompt).toContain('why a compass/nav button is missing');
        expect(prompt).not.toContain('[HIDDEN FROM PLAYERS]');
    });

    it('includes WWIK beat guidance when oocKnowledgeBeat is set', () => {
        const game: GameRecord = {
            gameId: 'dnd-wwik',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, [], {
            threadId: 'main',
            presentSlots: [0],
            oocOnlyBeat: true,
            oocKnowledgeBeat: true
        });
        expect(prompt).toContain('WWIK BEAT');
        expect(prompt).toContain('SERVER ROLLS');
        expect(prompt).toContain('RELEVANT LORE');
        expect(prompt).not.toContain('there are no SERVER ROLLS this beat');
    });

    it('WWIK bookkeeping system emits minimal JSON guidance', () => {
        const prompt = buildBookkeepingSystem({ oocKnowledgeBeat: true });
        expect(prompt).toContain('WWIK BEAT');
        expect(prompt).toContain('empty/minimal JSON');
    });

    it('OOC DM prompt lists only revealed objectives on tracker', () => {
        const game: GameRecord = {
            gameId: 'dnd-ooc-revealed',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: [],
                objectiveProgress: {
                    primaryComplete: false,
                    subquestsComplete: ['belaks-journal'],
                    revealedObjectiveIds: ['belaks-journal']
                }
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, [], {
            threadId: 'main',
            presentSlots: [0],
            oocOnlyBeat: true
        });
        expect(prompt).toContain('belaks-journal');
        expect(prompt).not.toContain('Rescue the captives');
        expect(prompt).not.toContain('recover-sapling');
    });

    it('includes OOC objective rules in bookkeeping system prompt', () => {
        const prompt = buildBookkeepingSystem({ oocOnlyBeat: true });
        expect(prompt).toContain('OOC-ONLY BEAT');
        expect(prompt).toContain('objectiveUpdate.objectiveRevealIds');
        expect(prompt).toContain('subquestComplete');
        expect(prompt).toContain('check off');
        expect(prompt).toContain('Never set primaryComplete or scenarioFailed on OOC-only beats');
        expect(prompt).toContain('xpAdd');
        expect(prompt).toContain('mapUpdate.doorStates');
        expect(prompt).toContain('companionUpdate');
        expect(prompt).toContain('forceUpdate');
        expect(prompt).not.toContain('Never set objectiveUpdate on OOC-only beats');
        expect(prompt).not.toContain('primaryComplete true for the primary id');
    });

    it('forbids objective updates on mixed beats in bookkeeping system prompt', () => {
        const prompt = buildBookkeepingSystem({ oocOnlyBeat: false });
        expect(prompt).toContain('Never set objectiveUpdate on OOC-only beats');
        expect(prompt).toContain('Never set subquestComplete to true or false');
        expect(prompt).toContain('CRITICAL: When narrative describes a creature as dead');
        expect(prompt).toContain('COMPANIONS vs FORCES');
        expect(prompt).toContain('roster panel');
    });

    it('instructs DM never to speak for player characters', () => {
        const game: GameRecord = {
            gameId: 'dnd-pc-voice',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, []);
        expect(prompt).toContain('Never speak for player characters');
        expect(prompt).toContain('Quoted dialogue is only for NPCs');
        expect(prompt).toContain('Only resolve actions for PCs who submitted PLAYER TURN(S)');
        expect(prompt).toContain('EXACTLY as written in PRESENT IN THIS SCENE');
        expect(prompt).toContain('DEFEATED IN THIS ROOM');
    });

    it('lists idle present PCs when only some players acted this beat', () => {
        const game: GameRecord = {
            gameId: 'dnd-idle-pc',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [
                { slotIndex: 0, name: 'Kenta', color: '#f00' },
                { slotIndex: 1, name: 'Friend', color: '#0f0' }
            ],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {
                    '0': {
                        id: 's0',
                        ownerSlot: 0,
                        name: 'Kenta',
                        class: 'Fighter',
                        race: 'Human',
                        gender: 'Male',
                        level: 1,
                        hp: { current: 10, max: 10 },
                        ac: 16,
                        abilities: { STR: 14, DEX: 12, CON: 14, INT: 10, WIS: 10, CHA: 10 },
                        savingThrows: [],
                        skills: [],
                        inventory: [],
                        spells: [],
                        spellSlots: { byLevel: {} },
                        languages: ['Common'],
                        features: [],
                        conditions: [],
                        xp: 0,
                        gold: 0,
                        notes: ''
                    },
                    '1': {
                        id: 's1',
                        ownerSlot: 1,
                        name: 'Hogo',
                        class: 'Wizard',
                        race: 'Human',
                        gender: 'Male',
                        level: 1,
                        hp: { current: 6, max: 6 },
                        ac: 12,
                        abilities: { STR: 8, DEX: 12, CON: 10, INT: 16, WIS: 12, CHA: 10 },
                        savingThrows: [],
                        skills: [],
                        inventory: [],
                        spells: [],
                        spellSlots: { byLevel: {} },
                        languages: ['Common'],
                        features: [],
                        conditions: [],
                        xp: 0,
                        gold: 0,
                        notes: ''
                    }
                },
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0, 1]),
                chatTail: []
            },
            createdAt: Date.now()
        };
        const prompt = buildDmSystemPrompt(game, [], {
            threadId: 'main',
            presentSlots: [0, 1],
            recentPlayerSlots: [0]
        });
        expect(prompt).toContain('PLAYER TURN PARTICIPATION');
        expect(prompt).toContain('Kenta (submitted PLAYER TURN this beat)');
        expect(prompt).toContain('Hogo (present but did NOT submit a turn this beat)');
        expect(prompt).toContain('"Hogo" is correct and is NOT "Hugo"');
    });

    it('includes scenario objectives in bookkeeping user prompt', () => {
        const game: GameRecord = {
            gameId: 'dnd-bookkeeping-objectives',
            status: 'ACTIVE',
            hostSlotIndex: 0,
            maxPlayers: 2,
            players: [{ slotIndex: 0, name: 'P', color: '#f00' }],
            dnd: {
                scenarioId: 'sunless-citadel',
                sheets: {},
                log: { compressedSummary: '', recentEvents: [] },
                party: createUnifiedPartyLayout([0]),
                chatTail: [],
                objectiveProgress: {
                    primaryComplete: false,
                    subquestsComplete: [],
                    revealedObjectiveIds: []
                }
            },
            createdAt: Date.now()
        };
        const prompt = buildBookkeepingUser('Aria briefs the party.', 'Bar asks about the sapling.', game);
        expect(prompt).toContain('SCENARIO OBJECTIVES');
        expect(prompt).toContain('recover-sapling');
        expect(prompt).toContain('[HIDDEN FROM PLAYERS]');
    });
});
