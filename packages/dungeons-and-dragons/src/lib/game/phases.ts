import type { CharacterSheet, DndGameState, GameRecord, Player, PlayerSetup } from './types';
import { createUnifiedPartyLayout, MAIN_THREAD_ID } from './partyLayout';
import { ensurePartyLayout } from './partyMigration';
import { getScenarioById } from './scenarios';
import { appendChatMessage } from './chatTail';
import { DEFAULT_NARRATIVE_MODEL } from './modelLabel';
import { rollAbilitiesForClass } from './abilityGeneration';
import { applyAdnd1eAbilityModifiers } from './adnd1eAbilityModifiers';
import type { CharacterGender } from './characterOptions';
import {
    startingFeatures,
    startingInventory,
    startingLanguages,
    startingSpells,
    startingSpellSlots
} from './characterLoadouts';
import { createExplorationMap } from './explorationMap';

export { appendChatMessage };

export function createStarterSheet(
    slot: number,
    playerName: string,
    charClass: string,
    race = 'Human',
    gender: CharacterGender = 'Male',
    rng: () => number = Math.random
): CharacterSheet {
    const rolled = rollAbilitiesForClass(charClass, rng);
    const { abilities, genderBonusStat } = applyAdnd1eAbilityModifiers(rolled, race, gender, rng);

    return {
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name: playerName || `Adventurer ${slot + 1}`,
        class: charClass,
        race,
        gender,
        ...(genderBonusStat ? { genderBonusStat } : {}),
        level: 1,
        hp: { current: 10, max: 10 },
        ac: 12,
        abilities,
        savingThrows: [],
        skills: [],
        inventory: startingInventory(charClass),
        spells: startingSpells(charClass),
        spellSlots: startingSpellSlots(charClass, 1),
        languages: startingLanguages(race),
        features: startingFeatures(charClass, race, rng),
        conditions: [],
        xp: 0,
        gold: 10,
        silver: 20,
        notes: ''
    };
}

export function createInitialDndState(
    scenarioId: string,
    players: Player[],
    playerSetups?: Record<string, PlayerSetup>
): DndGameState {
    const scenario = getScenarioById(scenarioId);
    const suggested = scenario?.suggestedClasses ?? ['Fighter', 'Cleric', 'Rogue', 'Wizard'];
    const sheets: Record<string, CharacterSheet> = {};
    const now = Date.now();

    for (const p of players) {
        if (!p.name.trim()) continue;
        const setup = playerSetups?.[String(p.slotIndex)];
        const cls = setup?.charClass ?? suggested[p.slotIndex % suggested.length] ?? 'Fighter';
        const race = setup?.race ?? 'Human';
        const gender = setup?.gender ?? 'Male';
        const name = setup?.characterName?.trim() || p.name;
        sheets[String(p.slotIndex)] = createStarterSheet(p.slotIndex, name, cls, race, gender);
    }

    const opening = scenario?.openingNarration ?? 'Your adventure begins.';
    const memberSlots = players.filter((p) => p.name.trim()).map((p) => p.slotIndex);
    const explorationMap = createExplorationMap(memberSlots, scenario?.startingLocation);

    return {
        scenarioId,
        sheets,
        log: { compressedSummary: '', recentEvents: [] },
        party: createUnifiedPartyLayout(memberSlots),
        ...(explorationMap ? { explorationMap } : {}),
        chatTail: [
            {
                id: `dm-open-${now}`,
                t: now,
                authorSlot: 'DM',
                kind: 'system',
                threadId: MAIN_THREAD_ID,
                text: opening,
                model: DEFAULT_NARRATIVE_MODEL
            }
        ]
    };
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    if (game.players.length === 0) return false;
    return game.players.every((p) => !p.isAI && p.name.trim().length > 0);
}

export function createLobbyDndState(scenarioId: string): DndGameState {
    return {
        scenarioId,
        sheets: {},
        log: { compressedSummary: '', recentEvents: [] },
        chatTail: []
    };
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastUpdateAt = now;
    if (!game.dnd.sheets || Object.keys(game.dnd.sheets).length === 0) {
        game.dnd = createInitialDndState(game.dnd.scenarioId, game.players, game.playerSetups);
        delete game.playerSetups;
    } else {
        ensurePartyLayout(game.dnd);
    }
}
