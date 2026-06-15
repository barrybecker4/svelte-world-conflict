import type { CharacterSheet, DndGameState, GameRecord, Player, PlayerSetup } from '../types';
import { createUnifiedPartyLayout, MAIN_THREAD_ID } from '../party/partyLayout';
import { ensurePartyLayout } from '../party/partyMigration';
import { getScenarioById } from '../scenario/scenarios';
import { scenarioCoverImageUrl } from '../scenario/scenarioAssets';
import { appendChatMessage } from '../chat/chatTail';
import { DEFAULT_NARRATIVE_MODEL } from '../display/chat/modelLabel';
import { rollAbilitiesForClass } from '../ability/abilityGeneration';
import { applyAdnd1eAbilityModifiers } from '../ability/adnd1eAbilityModifiers';
import type { CharacterGender } from '../character/characterOptions';
import {
    startingFeatures,
    startingInventory,
    startingLanguages,
    startingSpells,
    startingSpellSlots
} from '../character/creation/characterLoadouts';
import { startingAc, startingMaxHp } from '../character/creation/starterCombatStats';
import { createExplorationMap } from '../map/explorationMap';
import { ensureCampaignLevelsState, scenarioUsesBlueprintLevels } from '../level/levelState';
import {
    appearanceForSheet,
    pcVisualEntityId
} from '../character/visuals/characterPortraitAppearance';
import { mergeVisualEntities } from '../visual/visualRegistry';
import { createInitialObjectiveProgress } from '../scenario/objectiveProgress';
import { setPendingSceneImage } from '../sceneImage/state';
import { nearLevelUpStartingXp } from '../sheet/progression/xpProgress';

export { appendChatMessage };

export type InitialDndStateOptions = Pick<
    DndGameState,
    'consistentSceneImages' | 'sceneImageSize' | 'difficulty' | 'narrativeModel' | 'narrativeVerbosity' | 'nearLevelUpStart'
>;

function applyNearLevelUpStartingXpToSheets(state: DndGameState): void {
    if (!state.nearLevelUpStart) return;
    for (const sheet of Object.values(state.sheets)) {
        sheet.xp = nearLevelUpStartingXp(sheet.level ?? 1);
    }
}

export function createStarterSheet(
    slot: number,
    playerName: string,
    charClass: string,
    race = 'Human',
    gender: CharacterGender = 'Male',
    rng: () => number = Math.random,
    options?: { nearLevelUpStart?: boolean }
): CharacterSheet {
    const rolled = rollAbilitiesForClass(charClass, rng);
    const { abilities, genderBonusStat } = applyAdnd1eAbilityModifiers(rolled, race, gender, rng);
    const inventory = startingInventory(charClass);
    const features = startingFeatures(charClass, race, rng);
    const maxHp = startingMaxHp(charClass, abilities);

    return {
        id: `sheet-${slot}`,
        ownerSlot: slot,
        name: playerName || `Adventurer ${slot + 1}`,
        class: charClass,
        race,
        gender,
        ...(genderBonusStat ? { genderBonusStat } : {}),
        level: 1,
        hp: { current: maxHp, max: maxHp },
        ac: startingAc({ charClass, abilities, inventory, features }),
        abilities,
        savingThrows: [],
        skills: [],
        inventory,
        spells: startingSpells(charClass),
        spellSlots: startingSpellSlots(charClass, 1),
        languages: startingLanguages(race),
        features,
        conditions: [],
        xp: options?.nearLevelUpStart ? nearLevelUpStartingXp(1) : 0,
        gold: 10,
        silver: 10,
        notes: ''
    };
}

export function createInitialDndState(
    scenarioId: string,
    players: Player[],
    playerSetups?: Record<string, PlayerSetup>,
    sceneImageOptions?: InitialDndStateOptions,
    gameId?: string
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
        sheets[String(p.slotIndex)] = createStarterSheet(p.slotIndex, name, cls, race, gender, Math.random, {
            nearLevelUpStart: sceneImageOptions?.nearLevelUpStart === true
        });
    }

    const opening = scenario?.openingNarration ?? 'Your adventure begins.';
    const memberSlots = players.filter((p) => p.name.trim()).map((p) => p.slotIndex);

    const pcVisualEntries = Object.values(sheets).map((sheet) => ({
        id: pcVisualEntityId(sheet.ownerSlot),
        label: sheet.name,
        appearance: appearanceForSheet(sheet.race, sheet.class, sheet.gender)
    }));
    const visualRegistry = mergeVisualEntities(undefined, pcVisualEntries, now);

    const state: DndGameState = {
        scenarioId,
        ...(sceneImageOptions?.difficulty ? { difficulty: sceneImageOptions.difficulty } : {}),
        ...(sceneImageOptions?.narrativeModel
            ? { narrativeModel: sceneImageOptions.narrativeModel }
            : {}),
        ...(sceneImageOptions?.narrativeVerbosity
            ? { narrativeVerbosity: sceneImageOptions.narrativeVerbosity }
            : {}),
        objectiveProgress: createInitialObjectiveProgress(),
        sheets,
        log: { compressedSummary: '', recentEvents: [] },
        party: createUnifiedPartyLayout(memberSlots),
        visualRegistry,
        ...(sceneImageOptions?.consistentSceneImages
            ? { consistentSceneImages: true }
            : {}),
        ...(sceneImageOptions?.nearLevelUpStart ? { nearLevelUpStart: true } : {}),
        sceneImageSize: sceneImageOptions?.sceneImageSize,
        chatTail: [
            {
                id: `dm-open-${now}`,
                t: now,
                authorSlot: 'DM',
                kind: 'system',
                threadId: MAIN_THREAD_ID,
                text: opening,
                model: sceneImageOptions?.narrativeModel ?? DEFAULT_NARRATIVE_MODEL
            }
        ]
    };

    if (scenario && scenarioUsesBlueprintLevels(scenario)) {
        ensureCampaignLevelsState(
            {
                gameId: gameId ?? `local-${now}`,
                status: 'ACTIVE',
                hostSlotIndex: 0,
                maxPlayers: 4,
                players,
                dnd: state,
                createdAt: now
            },
            scenario,
            memberSlots
        );
    } else {
        const explorationMap = createExplorationMap(
            memberSlots,
            scenario?.startingLocation,
            opening
        );
        if (explorationMap) state.explorationMap = explorationMap;
    }

    if (scenario) {
        setPendingSceneImage(state, MAIN_THREAD_ID, {
            prompt: 'Scenario opening vista',
            status: 'ready',
            url: scenarioCoverImageUrl(scenario.id)
        });
    }

    applyNearLevelUpStartingXpToSheets(state);

    return state;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    if (game.players.length === 0) return false;
    return game.players.every((p) => !p.isAI && p.name.trim().length > 0);
}

export function createLobbyDndState(
    scenarioId: string,
    sceneImageOptions?: InitialDndStateOptions
): DndGameState {
    return {
        scenarioId,
        ...(sceneImageOptions?.difficulty ? { difficulty: sceneImageOptions.difficulty } : {}),
        ...(sceneImageOptions?.narrativeModel
            ? { narrativeModel: sceneImageOptions.narrativeModel }
            : {}),
        ...(sceneImageOptions?.narrativeVerbosity
            ? { narrativeVerbosity: sceneImageOptions.narrativeVerbosity }
            : {}),
        ...(sceneImageOptions?.nearLevelUpStart ? { nearLevelUpStart: true } : {}),
        objectiveProgress: createInitialObjectiveProgress(),
        sheets: {},
        log: { compressedSummary: '', recentEvents: [] },
        chatTail: [],
        ...(sceneImageOptions?.consistentSceneImages
            ? { consistentSceneImages: true }
            : {}),
        sceneImageSize: sceneImageOptions?.sceneImageSize
    };
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastUpdateAt = now;
    if (!game.dnd.sheets || Object.keys(game.dnd.sheets).length === 0) {
        game.dnd = createInitialDndState(game.dnd.scenarioId, game.players, game.playerSetups, {
            consistentSceneImages: game.dnd.consistentSceneImages,
            sceneImageSize: game.dnd.sceneImageSize,
            difficulty: game.dnd.difficulty,
            narrativeModel: game.dnd.narrativeModel,
            narrativeVerbosity: game.dnd.narrativeVerbosity,
            nearLevelUpStart: game.dnd.nearLevelUpStart
        }, game.gameId);
        applyNearLevelUpStartingXpToSheets(game.dnd);
        delete game.playerSetups;
    } else {
        ensurePartyLayout(game.dnd);
    }
}
