import { describe, it, expect } from 'vitest';
import { abilityModifier } from '../dice/dnd5eModifiers';
import { nearLevelUpStartingXp } from '../sheet/progression/xpProgress';
import { pcVisualEntityId } from '../character/visuals/characterPortraitAppearance';
import { startingMaxHp } from '../character/creation/starterCombatStats';
import { createInitialDndState, createLobbyDndState, createStarterSheet } from './phases';
import { getScenarioById } from '../scenario/scenarios';
import type { Player, PlayerSetup } from '../types';

describe('createStarterSheet', () => {
    it('uses chosen race and class', () => {
        const sheet = createStarterSheet(0, 'Aldric', 'Wizard', 'Elf');
        expect(sheet.race).toBe('Elf');
        expect(sheet.class).toBe('Wizard');
        expect(sheet.name).toBe('Aldric');
        expect(sheet.gender).toBe('Male');
    });

    it('starts with 10 gp and 10 sp', () => {
        const sheet = createStarterSheet(0, 'Aldric', 'Fighter', 'Human');
        expect(sheet.gold).toBe(10);
        expect(sheet.silver).toBe(10);
    });

    it('starts one XP below level 2 when nearLevelUpStart is enabled', () => {
        const sheet = createStarterSheet(0, 'Aldric', 'Fighter', 'Human', 'Male', Math.random, {
            nearLevelUpStart: true
        });
        expect(sheet.xp).toBe(nearLevelUpStartingXp(1));
        expect(sheet.level).toBe(1);
    });

    it('applies female ability modifiers with DEX bonus', () => {
        let roll = 0;
        const rng = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const sheet = createStarterSheet(0, 'Brina', 'Fighter', 'Human', 'Female', rng);
        expect(sheet.gender).toBe('Female');
        expect(sheet.abilities.STR).toBe(17);
        expect(sheet.abilities.DEX).toBe(19);
        expect(sheet.abilities.CON).toBe(18);
        expect(sheet.genderBonusStat).toBe('DEX');
    });

    it('randomly boosts CON for female characters', () => {
        let roll = 0;
        const rng = () => {
            roll++;
            return roll > 24 ? 0.9 : 0.999;
        };
        const sheet = createStarterSheet(0, 'Brina', 'Fighter', 'Human', 'Female', rng);
        expect(sheet.genderBonusStat).toBe('CON');
        expect(sheet.abilities.CON).toBe(19);
        expect(sheet.abilities.DEX).toBe(18);
    });

    it('applies elf racial and female modifiers together', () => {
        let roll = 0;
        const rng = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const sheet = createStarterSheet(0, 'Lyra', 'Fighter', 'Elf', 'Female', rng);
        expect(sheet.abilities.STR).toBe(17);
        expect(sheet.abilities.DEX).toBe(20);
        expect(sheet.abilities.CON).toBe(17);
        expect(sheet.genderBonusStat).toBe('DEX');
    });

    it('includes loadout fields for spellcasters', () => {
        const sheet = createStarterSheet(0, 'Aldric', 'Wizard', 'Elf');
        expect(sheet.inventory.length).toBeGreaterThan(1);
        expect(sheet.inventory.some((i) => i.id === 'starter-pack')).toBe(false);
        expect(sheet.spells.length).toBeGreaterThan(0);
        expect(sheet.spellSlots.byLevel['1']?.max).toBe(2);
        expect(sheet.languages).toContain('Elvish');
        expect(sheet.features.length).toBeGreaterThan(0);
    });

    it('includes gear but no spells for Fighter', () => {
        const sheet = createStarterSheet(1, 'Brina', 'Fighter', 'Human');
        expect(sheet.inventory.some((i) => i.id === 'longsword')).toBe(true);
        expect(sheet.spells).toEqual([]);
        expect(Object.keys(sheet.spellSlots.byLevel)).toHaveLength(0);
    });

    it('derives HP from class hit die and CON', () => {
        let roll = 0;
        const rng = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const fighter = createStarterSheet(0, 'Brina', 'Fighter', 'Human', 'Male', rng);
        roll = 0;
        const rng2 = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const wizard = createStarterSheet(0, 'Aldric', 'Wizard', 'Human', 'Male', rng2);
        expect(fighter.hp.max).toBe(
            startingMaxHp('Fighter', fighter.abilities)
        );
        expect(wizard.hp.max).toBe(
            startingMaxHp('Wizard', wizard.abilities)
        );
        expect(fighter.hp.max).toBeGreaterThan(wizard.hp.max);
        expect(fighter.hp.current).toBe(fighter.hp.max);
    });

    it('derives AC from starting gear and class features', () => {
        const fighter = createStarterSheet(0, 'Brina', 'Fighter', 'Human');
        const wizard = createStarterSheet(0, 'Aldric', 'Wizard', 'Human');
        const barbarian = createStarterSheet(0, 'Grok', 'Barbarian', 'Human');
        expect(fighter.inventory.some((i) => i.id === 'chain-mail')).toBe(true);
        expect(fighter.ac).toBeGreaterThanOrEqual(16);
        expect(wizard.ac).toBe(10 + abilityModifier(wizard.abilities.DEX));
        expect(barbarian.features).toContain('Unarmored Defense');
        expect(barbarian.ac).toBe(
            10 +
                abilityModifier(barbarian.abilities.DEX) +
                abilityModifier(barbarian.abilities.CON)
        );
    });

    it('race CON adjustments affect starting HP', () => {
        let roll = 0;
        const rng = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const elf = createStarterSheet(0, 'Lyra', 'Fighter', 'Elf', 'Male', rng);
        roll = 0;
        const rng2 = () => {
            roll++;
            return roll > 24 ? 0 : 0.999;
        };
        const dwarf = createStarterSheet(0, 'Thorin', 'Fighter', 'Dwarf', 'Male', rng2);
        expect(dwarf.abilities.CON).toBeGreaterThan(elf.abilities.CON);
        expect(dwarf.hp.max).toBeGreaterThan(elf.hp.max);
    });
});

describe('createInitialDndState', () => {
    const players: Player[] = [
        { slotIndex: 0, name: 'Aldric', color: '#fff', isAI: false },
        { slotIndex: 1, name: 'Brina', color: '#000', isAI: false }
    ];

    it('applies playerSetups when building sheets', () => {
        const setups: Record<string, PlayerSetup> = {
            '0': { characterName: 'Aldric', race: 'Elf', charClass: 'Wizard', gender: 'Male' },
            '1': { characterName: 'Brina', race: 'Dwarf', charClass: 'Cleric', gender: 'Female' }
        };
        const state = createInitialDndState('sunless-citadel', players, setups);
        expect(state.sheets['0']?.race).toBe('Elf');
        expect(state.sheets['0']?.class).toBe('Wizard');
        expect(state.sheets['1']?.race).toBe('Dwarf');
        expect(state.sheets['1']?.class).toBe('Cleric');
    });

    it('falls back to suggested classes without setups', () => {
        const suggested =
            getScenarioById('sunless-citadel')?.suggestedClasses ??
            ['Fighter', 'Cleric', 'Rogue', 'Wizard'];
        const state = createInitialDndState('sunless-citadel', players);
        expect(state.sheets['0']?.class).toBe(suggested[0]);
        expect(state.sheets['1']?.class).toBe(suggested[1]);
    });

    it('seeds pc-{slot} visual registry entries at game start', () => {
        const setups: Record<string, PlayerSetup> = {
            '1': { characterName: 'Brina', race: 'Dwarf', charClass: 'Cleric', gender: 'Female' }
        };
        const state = createInitialDndState('sunless-citadel', players, setups);
        const id0 = pcVisualEntityId(0);
        const id1 = pcVisualEntityId(1);
        expect(state.visualRegistry?.[id0]?.label).toBe('Aldric');
        expect(state.visualRegistry?.[id1]?.label).toBe('Brina');
        expect(state.visualRegistry?.[id0]?.appearance).toContain('portrait');
        expect(state.visualRegistry?.[id1]?.appearance.toLowerCase()).toContain('female');
    });

    it('seeds the scenario starter scene image at game start', () => {
        const state = createInitialDndState('sunless-citadel', players);
        expect(state.pendingImagesByThread?.main?.url).toBe('/scenarios/sunless-citadel.webp');
        expect(state.pendingImagesByThread?.main?.status).toBe('ready');
    });

    it('preserves difficulty from lobby options', () => {
        const state = createInitialDndState('sunless-citadel', players, undefined, {
            difficulty: 'hard'
        });
        expect(state.difficulty).toBe('hard');
    });

    it('stores narrativeModel and uses it on opening DM chat when provided', () => {
        const model = '@cf/meta/llama-3.1-8b-instruct-fast';
        const state = createInitialDndState('sunless-citadel', players, undefined, {
            narrativeModel: model
        });
        expect(state.narrativeModel).toBe(model);
        expect(state.chatTail[0]?.model).toBe(model);
    });

    it('starts PCs near level-up when nearLevelUpStart is enabled', () => {
        const state = createInitialDndState('sunless-citadel', players, undefined, {
            nearLevelUpStart: true
        });
        expect(state.sheets['0']?.xp).toBe(nearLevelUpStartingXp(1));
        expect(state.sheets['1']?.xp).toBe(nearLevelUpStartingXp(1));
    });
});

describe('createLobbyDndState', () => {
    it('stores narrativeModel when provided', () => {
        const model = '@cf/meta/llama-3.1-8b-instruct-fast';
        const state = createLobbyDndState('sunless-citadel', { narrativeModel: model });
        expect(state.narrativeModel).toBe(model);
    });
});
