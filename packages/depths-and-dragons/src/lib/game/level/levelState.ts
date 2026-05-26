import type {
    CampaignLevelState,
    CampaignLevelsState,
    EntityRuntimeState,
    GameRecord,
    LevelBlueprint,
    Scenario
} from '../types';
import {
    getLevelConstraints,
    levelDefinitionFor,
    requireLevelConstraints,
    resolveStartingLevelId,
    transitionsFromLevel
} from './levelConstraints';
import {
    allowProceduralMapFallback,
    hasStaticMapBank,
    loadStaticBlueprint,
    selectVariantId
} from './mapBank';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import {
    mergeBlueprintWithConstraints,
    validateBlueprintAgainstConstraints
} from './blueprintValidator';
import {
    createInitialRevealState,
    projectLevelToExplorationMap,
    syncExploredFromReveal
} from './blueprintToMap';
import { campaignLevelSeed } from './levelSeed';
import type { LevelBlueprintLlmOutput } from './levelBlueprintSchema';

interface ResolvedBlueprint {
    blueprint: LevelBlueprint;
    variantId?: string;
}

function resolveBlueprintForLevel(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    prebuiltBlueprint?: LevelBlueprint | LevelBlueprintLlmOutput,
    preferredVariantId?: string
): ResolvedBlueprint {
    const constraints = requireLevelConstraints(scenario.id);
    const seed = campaignLevelSeed(game.gameId, levelId);
    const now = Date.now();

    if (prebuiltBlueprint && 'levelId' in prebuiltBlueprint) {
        return {
            blueprint: prebuiltBlueprint,
            variantId: prebuiltBlueprint.variantId
        };
    }

    if (prebuiltBlueprint) {
        const blueprint = mergeBlueprintWithConstraints(
            prebuiltBlueprint,
            constraints,
            levelId,
            seed,
            now
        );
        const validation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (validation.ok) {
            return { blueprint };
        }
    }

    if (hasStaticMapBank(scenario.id)) {
        const variantId =
            preferredVariantId ?? selectVariantId(game.gameId, levelId, scenario.id);
        const blueprint = loadStaticBlueprint(scenario.id, levelId, variantId);
        return { blueprint, variantId };
    }

    if (allowProceduralMapFallback()) {
        return {
            blueprint: generateProceduralBlueprint(constraints, levelId, game.gameId, now)
        };
    }

    throw new Error(
        `No static map bank for scenario "${scenario.id}" (level ${levelId}). Run generate:map-variants or set ALLOW_PROCEDURAL_MAP_FALLBACK=true.`
    );
}

export function scenarioUsesBlueprintLevels(scenario: Scenario | undefined): boolean {
    if (!scenario?.useBlueprintLevels) return false;
    return getLevelConstraints(scenario.id) != null;
}

export function ensureCampaignLevelsState(
    game: GameRecord,
    scenario: Scenario,
    memberSlots: number[],
    preferredVariantId?: string
): CampaignLevelsState {
    if (game.dnd.campaignLevels?.mode === 'blueprint') {
        return game.dnd.campaignLevels;
    }
    const constraints = requireLevelConstraints(scenario.id);
    const startingLevelId = resolveStartingLevelId(
        scenario.id,
        scenario.startingLocation?.id,
        scenario.startingLevelId
    );
    const levelDef = levelDefinitionFor(constraints, startingLevelId);
    const { blueprint, variantId } = resolveBlueprintForLevel(
        game,
        scenario,
        startingLevelId,
        undefined,
        preferredVariantId
    );
    const revealState = createInitialRevealState(
        levelDef.startingRoomId,
        memberSlots,
        blueprint.entities
    );
    const campaignLevels: CampaignLevelsState = {
        activeLevelId: startingLevelId,
        mode: 'blueprint',
        levelsById: {
            [startingLevelId]: { blueprint, revealState, variantId }
        }
    };
    game.dnd.campaignLevels = campaignLevels;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        campaignLevels.levelsById[startingLevelId]!,
        constraints,
        memberSlots
    );
    return campaignLevels;
}

export function getActiveLevelState(game: GameRecord): CampaignLevelState | undefined {
    const levels = game.dnd.campaignLevels;
    if (!levels) return undefined;
    return levels.levelsById[levels.activeLevelId];
}

export function ensureLevelGenerated(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    memberSlots: number[],
    prebuiltBlueprint?: LevelBlueprint | LevelBlueprintLlmOutput,
    preferredVariantId?: string
): CampaignLevelState {
    const constraints = requireLevelConstraints(scenario.id);
    const levels = game.dnd.campaignLevels ?? {
        activeLevelId: levelId,
        mode: 'blueprint' as const,
        levelsById: {}
    };
    game.dnd.campaignLevels = levels;

    const existing = levels.levelsById[levelId];
    if (existing) return existing;

    const { blueprint, variantId } = resolveBlueprintForLevel(
        game,
        scenario,
        levelId,
        prebuiltBlueprint,
        preferredVariantId
    );

    const levelDef = levelDefinitionFor(constraints, levelId);
    const revealState = createInitialRevealState(
        levelDef.startingRoomId,
        memberSlots,
        blueprint.entities
    );
    const levelState: CampaignLevelState = { blueprint, revealState, variantId };
    levels.levelsById[levelId] = levelState;
    return levelState;
}

export function switchActiveLevel(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    memberSlots: number[],
    entryRoomId?: string
): void {
    const constraints = requireLevelConstraints(scenario.id);
    const levelState = ensureLevelGenerated(game, scenario, levelId, memberSlots);
    const positions: Record<string, string> = {};
    const targetRoom = entryRoomId ?? levelDefinitionFor(constraints, levelId).startingRoomId;
    for (const slot of memberSlots) {
        positions[String(slot)] = targetRoom;
        if (!levelState.revealState.revealedBySlot[String(slot)]) {
            levelState.revealState.revealedBySlot[String(slot)] = [];
        }
        const slotRevealed = levelState.revealState.revealedBySlot[String(slot)]!;
        if (!slotRevealed.includes(targetRoom)) {
            slotRevealed.push(targetRoom);
        }
    }
    if (!levelState.revealState.revealedRoomIds.includes(targetRoom)) {
        levelState.revealState.revealedRoomIds.push(targetRoom);
    }

    game.dnd.campaignLevels!.activeLevelId = levelId;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        memberSlots,
        positions
    );
}

export interface BlueprintLevelTransitionTarget {
    fromRoomId?: string;
    toLevelId: string;
    toRoomId: string;
}

export function hasBlueprintTownIntent(text: string): boolean {
    return /\b(?:town|oakhurst|market\s+square)\b/i.test(text.toLowerCase());
}

/** True when prose clearly describes leaving upward to the surface, not ambient location words. */
export function hasBlueprintAscendIntent(text: string): boolean {
    const lower = text.toLowerCase();
    return (
        /\b(?:back\s+(?:up\s+)?to\s+(?:the\s+)?(?:surface|daylight|open\s+air|ravine(?:\s+(?:edge|top|mouth|rim|mouth))?)|stairs?\s+up|up\s+the\s+stairs?)\b/i.test(
            lower
        ) ||
        /\b(?:climb(?:s|ed|ing)?|ascend(?:s|ed|ing)?|emerge(?:s|d)?)\s+(?:back\s+)?(?:up\s+)?(?:the\s+)?(?:stairs?|to\s+(?:the\s+)?(?:surface|daylight|ravine))\b/i.test(
            lower
        ) ||
        /\b(?:exit(?:s|ed|ing)?|leave(?:s|d|ing)?|return(?:s|ed|ing)?|retreat(?:s|ed|ing)?|flee(?:s|ed|ing)?)\s+(?:from\s+)?(?:the\s+)?(?:citadel|dungeon|cave|depths|underground|dark)\b/i.test(
            lower
        ) ||
        /\b(?:return(?:s|ed|ing)?|head(?:s|ed|ing)?|go(?:es|ne|ing)?)\s+(?:back\s+)?to\s+(?:the\s+)?(?:surface|ravine(?:\s+(?:edge|top|mouth|rim))?)\b/i.test(
            lower
        )
    );
}

export function hasBlueprintTravelIntent(text: string): boolean {
    if (!text.trim()) return false;
    const lower = text.toLowerCase();
    const returnToStart =
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back|head(?:s|ed|ing)?\s+back|walk(?:s|ed|ing)?\s+back|back\s+to)\s+(?:to\s+)?(?:the\s+)?(?:start(?:ing\s+(?:point|spot|area))?|ravine\s+stairs?)\b/i.test(
            lower
        ) ||
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back)\s+(?:to\s+)?(?:where\s+(?:you|we)\s+started|the\s+stairs?\s+where\s+(?:you|we)\s+began)\b/i.test(
            lower
        );
    return (
        returnToStart ||
        hasBlueprintAscendIntent(text) ||
        hasBlueprintDescendIntent(text) ||
        hasBlueprintTownIntent(text)
    );
}

export function hasBlueprintDescendIntent(text: string): boolean {
    const lower = text.toLowerCase();
    const headsDownPassage =
        /\bhead(?:s|ed|ing)?\s+down\s+the\s+(?:north|south|east|west|northern|southern|eastern|western)\b/i.test(
            lower
        );
    if (headsDownPassage) return false;
    if (
        /\bhead(?:s|ed|ing)?\s+down\b/i.test(lower) &&
        /\b(?:south|west|east|north)(?:ern)?\s+along\b/i.test(lower)
    ) {
        return false;
    }
    if (
        /\bhead(?:s|ed|ing)?\s+down\b/i.test(lower) &&
        /\b(?:ravine|grove|rim|surface|cart\s+track|outdoor|twisted\s+trees?)\b/i.test(lower)
    ) {
        return false;
    }
    if (
        /\b(?:descend(?:s|ed|ing)?|climb(?:s|ed|ing)?\s+down|go(?:es|ne|ing)?\s+down|head(?:s|ed|ing)?\s+down|down\s+the\s+stairs?)\b/i.test(
            lower
        )
    ) {
        return true;
    }
    if (/\binto\s+the\s+(?:dungeon|depths|dark)\b/i.test(lower)) return true;
    if (
        /\binto\s+the\s+citadel\b/i.test(lower) &&
        /\b(?:go|head|walk|step|pass|enter)\w*\s+through\b/i.test(lower)
    ) {
        return false;
    }
    return /\b(?:descend|climb\s+down|go\s+down|head\s+down).*\binto\s+the\s+citadel\b/i.test(
        lower
    );
}

export function findBlueprintLevelTransition(
    constraints: ReturnType<typeof requireLevelConstraints>,
    activeLevelId: string,
    currentRoomId: string,
    combinedText: string
): BlueprintLevelTransitionTarget | undefined {
    const lower = combinedText.toLowerCase();

    if (hasBlueprintTownIntent(lower)) {
        const townDef = constraints.levels.find((l) => l.kind === 'town');
        if (townDef) {
            let toRoomId = townDef.startingRoomId;
            if (/\b(?:shrine|roadside)\b/i.test(lower)) {
                const shrine = constraints.requiredRooms.find(
                    (r) => r.levelId === townDef.id && r.roomId === 'shrine'
                );
                if (shrine) toRoomId = shrine.roomId;
            }
            return { toLevelId: townDef.id, toRoomId };
        }
    }

    if (hasBlueprintAscendIntent(lower)) {
        const up = constraints.levelTransitions.find(
            (t) => t.fromLevelId === activeLevelId && t.direction === 'up'
        );
        if (up) {
            return { fromRoomId: up.fromRoomId, toLevelId: up.toLevelId, toRoomId: up.toRoomId };
        }
    }

    if (hasBlueprintDescendIntent(lower)) {
        const fromCurrent = constraints.levelTransitions.find(
            (t) => t.fromRoomId === currentRoomId && t.direction === 'down'
        );
        if (fromCurrent) {
            return {
                fromRoomId: fromCurrent.fromRoomId,
                toLevelId: fromCurrent.toLevelId,
                toRoomId: fromCurrent.toRoomId
            };
        }
        const levelDown = constraints.levelTransitions.find(
            (t) => t.fromLevelId === activeLevelId && t.direction === 'down'
        );
        if (levelDown) {
            if (levelDown.fromRoomId !== currentRoomId) {
                return { toLevelId: activeLevelId, toRoomId: levelDown.fromRoomId };
            }
            return {
                fromRoomId: levelDown.fromRoomId,
                toLevelId: levelDown.toLevelId,
                toRoomId: levelDown.toRoomId
            };
        }
    }

    const norm = combinedText.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    for (const t of constraints.levelTransitions) {
        if (t.fromLevelId !== activeLevelId || t.fromRoomId !== currentRoomId) continue;
        if (t.direction !== 'enter' && t.direction !== 'exit') continue;
        const labelNorm = t.label
            ? t.label.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
            : '';
        const actionPhrase =
            t.direction === 'down'
                ? 'descend the staircase'
                : t.direction === 'up'
                  ? 'climb back up the stairs'
                  : t.direction === 'exit'
                    ? t.label
                        ? `take ${t.label.toLowerCase()}`
                        : 'exit to the surface'
                    : t.direction === 'enter'
                      ? t.label
                          ? `enter via ${t.label.toLowerCase()}`
                          : 'enter'
                      : 'go';
        const actionNorm = actionPhrase
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        const matchesPhrase = (phrase: string): boolean => {
            if (!phrase) return false;
            if (norm === phrase || norm.includes(phrase) || phrase.includes(norm)) return true;
            const words = phrase.split(' ').filter((w) => w.length > 2);
            return words.length > 0 && words.every((w) => norm.includes(w));
        };
        if (matchesPhrase(labelNorm) || matchesPhrase(actionNorm)) {
            return {
                fromRoomId: currentRoomId,
                toLevelId: t.toLevelId,
                toRoomId: t.toRoomId
            };
        }
    }

    return undefined;
}

export function applyBlueprintLevelTransition(
    game: GameRecord,
    scenario: Scenario,
    transition: BlueprintLevelTransitionTarget,
    memberSlots: number[]
): { toLevelId: string; toRoomId: string } {
    ensureLevelGenerated(game, scenario, transition.toLevelId, memberSlots);
    switchActiveLevel(game, scenario, transition.toLevelId, memberSlots, transition.toRoomId);
    return { toLevelId: transition.toLevelId, toRoomId: transition.toRoomId };
}

/** @deprecated Use applyBlueprintLevelTransition */
export function resolveLevelTransition(
    game: GameRecord,
    scenario: Scenario,
    fromRoomId: string,
    memberSlots: number[]
): { toLevelId: string; toRoomId: string } | undefined {
    const levels = game.dnd.campaignLevels;
    if (!levels) return undefined;
    const constraints = requireLevelConstraints(scenario.id);
    const transitions = transitionsFromLevel(constraints, levels.activeLevelId);
    const match =
        transitions.find((t) => t.fromRoomId === fromRoomId) ??
        findBlueprintLevelTransition(
            constraints,
            levels.activeLevelId,
            fromRoomId,
            'return to surface'
        );
    if (!match) return undefined;
    return applyBlueprintLevelTransition(
        game,
        scenario,
        {
            fromRoomId: match.fromRoomId,
            toLevelId: match.toLevelId,
            toRoomId: match.toRoomId
        },
        memberSlots
    );
}

export function addRoomsToRevealState(
    levelState: CampaignLevelState,
    roomIds: string[],
    witnessingSlots: Array<string | number>
): boolean {
    let changed = false;
    for (const roomId of roomIds) {
        if (!levelState.blueprint.rooms.some((r) => r.id === roomId)) continue;
        if (!levelState.revealState.revealedRoomIds.includes(roomId)) {
            levelState.revealState.revealedRoomIds.push(roomId);
            changed = true;
        }
        for (const slot of witnessingSlots) {
            const key = String(slot);
            const list = levelState.revealState.revealedBySlot[key] ?? [];
            if (!list.includes(roomId)) {
                levelState.revealState.revealedBySlot[key] = [...list, roomId];
                changed = true;
            }
        }
    }
    return changed;
}

export function projectActiveBlueprintMap(
    game: GameRecord,
    memberSlots: number[],
    positions?: Record<string, string>
): void {
    const levels = game.dnd.campaignLevels;
    if (!levels) return;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const slots =
        memberSlots.length > 0
            ? memberSlots
            : Object.keys(game.dnd.explorationMap?.positions ?? {})
                  .map((k) => parseInt(k, 10))
                  .filter((n) => !Number.isNaN(n));
    const nextPositions = positions ?? game.dnd.explorationMap?.positions;
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        slots,
        nextPositions
    );
    syncExploredFromReveal(game.dnd.explorationMap, levelState.revealState);
}

export function revealRoomInActiveLevel(
    game: GameRecord,
    roomId: string,
    witnessingSlots: string[]
): boolean {
    const levels = game.dnd.campaignLevels;
    if (!levels || !game.dnd.explorationMap?.blueprintLevelId) return false;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return false;

    const changed = addRoomsToRevealState(levelState, [roomId], witnessingSlots);
    const memberSlots = witnessingSlots.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
    projectActiveBlueprintMap(game, memberSlots);
    return changed;
}

export function updateEntityStateInActiveLevel(
    game: GameRecord,
    entityId: string,
    state: EntityRuntimeState
): boolean {
    const levels = game.dnd.campaignLevels;
    if (!levels) return false;
    const levelState = levels.levelsById[levels.activeLevelId];
    if (!levelState) return false;
    if (!levelState.blueprint.entities.some((e) => e.id === entityId)) return false;
    levelState.revealState.entityStates[entityId] = state;

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const memberSlots = Object.keys(game.dnd.explorationMap?.positions ?? {}).map((k) =>
        parseInt(k, 10)
    );
    game.dnd.explorationMap = projectLevelToExplorationMap(
        levelState,
        constraints,
        memberSlots,
        game.dnd.explorationMap?.positions
    );
    return true;
}

export function persistBlueprintDoorStates(
    game: GameRecord,
    doorStates: Array<{ from: string; to: string; open: boolean }> | undefined
): void {
    const levelState = getActiveLevelState(game);
    if (!levelState || !doorStates?.length) return;
    for (const door of doorStates) {
        const from = door.from.trim();
        const to = door.to.trim();
        for (const conn of levelState.blueprint.connections) {
            if (
                (conn.from === from && conn.to === to) ||
                (conn.from === to && conn.to === from)
            ) {
                conn.doorOpen = door.open;
            }
        }
    }
}

export function hydrateCampaignLevels(game: GameRecord, scenario: Scenario): void {
    if (!scenarioUsesBlueprintLevels(scenario)) return;
    if (!game.dnd.campaignLevels) return;
    const constraints = requireLevelConstraints(scenario.id);
    const activeLevelId = game.dnd.campaignLevels.activeLevelId;
    const active = game.dnd.campaignLevels.levelsById[activeLevelId];
    if (!active) return;
    const memberSlots = Object.keys(game.dnd.sheets).map((k) => parseInt(k, 10));
    const validRoomIds = new Set(active.blueprint.rooms.map((r) => r.id));
    const startingRoomId = levelDefinitionFor(constraints, activeLevelId).startingRoomId;
    const positions: Record<string, string> = {};
    for (const slot of memberSlots) {
        const key = String(slot);
        const locId = game.dnd.explorationMap?.positions[key];
        if (locId && validRoomIds.has(locId)) {
            positions[key] = locId;
        } else {
            positions[key] = startingRoomId;
        }
    }
    game.dnd.explorationMap = projectLevelToExplorationMap(
        active,
        constraints,
        memberSlots,
        positions
    );
}

export function allKnownRoomIds(game: GameRecord): Set<string> {
    const ids = new Set<string>();
    const levels = game.dnd.campaignLevels;
    if (!levels) return ids;
    for (const state of Object.values(levels.levelsById)) {
        for (const room of state.blueprint.rooms) {
            ids.add(room.id);
        }
    }
    return ids;
}

export function isBlueprintMode(game: GameRecord): boolean {
    return game.dnd.campaignLevels?.mode === 'blueprint';
}
