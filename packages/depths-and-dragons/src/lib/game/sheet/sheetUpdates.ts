import type { CharacterSheet, GameRecord } from '../types';
import type { BookkeepingDiff, MapUpdate, SheetDelta } from '../bookkeeping/bookkeeping';
import { applyCurrencyDelta } from './currency';
import { normalizeCharacterSheet } from './sheetDefaults';
import { resolveSheetKey } from './sheetKeys';
import { slotLevelKey } from '../spell/spellSlots';
import { shouldApplyBookkeepingPartyRegroup } from '../bookkeeping/partyRegroupBookkeeping';
import { applyPartyRegroup, shareExplorationOnPartyRegroup } from '../party/partyRegroup';
import { mergeVisualEntities } from '../visual/visualRegistry';
import {
    applyMapUpdate,
    ensureExplorationMap,
    hasMapUpdateContent,
    prepareExplorationMapForRender,
    slotsWitnessingThread
} from '../map/explorationMap';
import type { PlayerMovementResolutionAccepted } from '../level/resolvePlayerMovement';
import { getScenarioById } from '../scenario/scenarios';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../scenario/objectiveProgress';
import {
    applyBlueprintMapUpdate,
    hasBlueprintMapUpdateContent,
    rejectUnknownDiscoverInBlueprintMode
} from '../level/applyBlueprintMapUpdate';
import { inferLevelTransitionFromPlayerText } from '../map/explorationMapFormat';
import { inferTravelDirection } from '../map/mapDirections';
import {
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent,
    hydrateCampaignLevels,
    isBlueprintMode,
    scenarioUsesBlueprintLevels
} from '../level/levelState';

function cloneSheetForDelta(sheet: CharacterSheet): CharacterSheet {
    return normalizeCharacterSheet({
        ...sheet,
        inventory: [...sheet.inventory],
        conditions: [...sheet.conditions],
        spells: [...sheet.spells],
        languages: [...(sheet.languages ?? ['Common'])],
        features: [...(sheet.features ?? [])],
        spellSlots: {
            byLevel: Object.fromEntries(
                Object.entries(sheet.spellSlots?.byLevel ?? {}).map(([k, v]) => [k, { ...v }])
            )
        }
    });
}

function applyHpDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (!delta.hp) return;
    sheet.hp = {
        current: delta.hp.current ?? sheet.hp.current,
        max: delta.hp.max ?? sheet.hp.max
    };
}

function applyInventoryDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.inventoryAdd) {
        for (const item of delta.inventoryAdd) {
            const existing = sheet.inventory.find((i) => i.id === item.id);
            if (existing) {
                existing.quantity = (existing.quantity ?? 1) + (item.quantity ?? 1);
            } else {
                sheet.inventory.push({ ...item, quantity: item.quantity ?? 1 });
            }
        }
    }
    if (delta.inventoryRemove) {
        sheet.inventory = sheet.inventory.filter((i) => !delta.inventoryRemove!.includes(i.id));
    }
}

function applyConditionDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.conditionAdd) {
        for (const c of delta.conditionAdd) {
            if (!sheet.conditions.includes(c)) sheet.conditions.push(c);
        }
    }
    if (delta.conditionRemove) {
        sheet.conditions = sheet.conditions.filter((c) => !delta.conditionRemove!.includes(c));
    }
}

function applySpellAndSlotDelta(sheet: CharacterSheet, delta: SheetDelta): void {
    if (delta.spellAdd) {
        for (const spell of delta.spellAdd) {
            if (!sheet.spells.some((s) => s.id === spell.id)) {
                sheet.spells.push(spell);
            }
        }
    }
    if (delta.spellRemove) {
        sheet.spells = sheet.spells.filter((s) => !delta.spellRemove!.includes(s.id));
    }
    if (delta.languageAdd) {
        for (const lang of delta.languageAdd) {
            if (!sheet.languages.includes(lang)) sheet.languages.push(lang);
        }
    }
    if (delta.languageRemove) {
        sheet.languages = sheet.languages.filter((l) => !delta.languageRemove!.includes(l));
    }
    if (delta.featureAdd) {
        for (const feat of delta.featureAdd) {
            if (!sheet.features.includes(feat)) sheet.features.push(feat);
        }
    }
    if (delta.featureRemove) {
        sheet.features = sheet.features.filter((f) => !delta.featureRemove!.includes(f));
    }
    if (delta.spellSlotUse) {
        const key = slotLevelKey(delta.spellSlotUse.level);
        const entry = sheet.spellSlots.byLevel[key];
        if (entry) {
            const count = delta.spellSlotUse.count ?? 1;
            entry.used = Math.min(entry.max, entry.used + count);
        }
    }
    if (delta.longRest) {
        for (const entry of Object.values(sheet.spellSlots.byLevel)) {
            entry.used = 0;
        }
    }
}

function applySheetDelta(sheet: CharacterSheet, delta: SheetDelta): CharacterSheet {
    const next = cloneSheetForDelta(sheet);

    applyHpDelta(next, delta);

    applyInventoryDelta(next, delta);
    applyConditionDelta(next, delta);

    if (delta.level !== undefined) next.level = delta.level;
    if (delta.xpAdd !== undefined) next.xp = (next.xp ?? 0) + delta.xpAdd;
    if (delta.xp !== undefined) next.xp = delta.xp;
    if (
        delta.goldAdd !== undefined ||
        delta.silverAdd !== undefined ||
        delta.gold !== undefined ||
        delta.silver !== undefined
    ) {
        const currency = applyCurrencyDelta(
            { gold: next.gold, silver: next.silver ?? 0 },
            {
                goldAdd: delta.goldAdd,
                silverAdd: delta.silverAdd,
                gold: delta.gold,
                silver: delta.silver
            }
        );
        next.gold = currency.gold;
        next.silver = currency.silver;
    }
    if (delta.notesAppend) next.notes = (next.notes ? next.notes + '\n' : '') + delta.notesAppend;

    applySpellAndSlotDelta(next, delta);

    return next;
}

export interface ApplyBookkeepingOptions {
    /** DM narrative for this turn — used to infer mapUpdate when the LLM omits it */
    narrative?: string;
    /** Formatted player batch — used for travel direction in map inference */
    playerTurns?: string;
    /** True when every player message this beat is OOC Ask */
    oocOnlyBeat?: boolean;
    /** Pre-validated player movement from resolvePlayerMovement */
    validatedMovement?: import('../level/resolvePlayerMovement').PlayerMovementResolution;
}

function shouldRejectBookkeepingLevelTransition(
    playerTurns: string | undefined,
    mapUpdate: MapUpdate | undefined,
    validated?: ApplyBookkeepingOptions['validatedMovement']
): boolean {
    if (!mapUpdate?.levelTransition || !playerTurns?.trim()) return false;
    if (
        validated?.status === 'accepted' &&
        validated.mapUpdate.levelTransition?.toLevelId === mapUpdate.levelTransition.toLevelId &&
        validated.mapUpdate.levelTransition.toRoomId === mapUpdate.levelTransition.toRoomId
    ) {
        return false;
    }
    if (
        hasBlueprintTownIntent(playerTurns) ||
        hasBlueprintAscendIntent(playerTurns) ||
        hasBlueprintDescendIntent(playerTurns)
    ) {
        return false;
    }
    return Boolean(inferTravelDirection(playerTurns));
}

function mergeValidatedMovementMapUpdate(
    validated: import('../level/resolvePlayerMovement').PlayerMovementResolutionAccepted,
    bookkeeping?: MapUpdate
): MapUpdate {
    return {
        reveal: validated.mapUpdate.reveal,
        move: validated.mapUpdate.move,
        levelTransition: validated.mapUpdate.levelTransition,
        doorStates: bookkeeping?.doorStates,
        present: bookkeeping?.present,
        clearPresent: bookkeeping?.clearPresent,
        landmarks: bookkeeping?.landmarks,
        entityStates: bookkeeping?.entityStates,
        discover: undefined
    };
}

function applyInferredLevelTransition(
    game: GameRecord,
    mapUpdate: MapUpdate | undefined,
    threadId: string,
    playerTurns: string | undefined
): MapUpdate | undefined {
    if (!playerTurns?.trim() || !isBlueprintMode(game) || !game.dnd.explorationMap) {
        return mapUpdate;
    }
    const slots = slotsWitnessingThread(game, threadId);
    const anchorSlot = slots[0];
    if (anchorSlot == null) return mapUpdate;
    const fromRoomId = game.dnd.explorationMap.positions[String(anchorSlot)];
    if (!fromRoomId) return mapUpdate;

    const transition = inferLevelTransitionFromPlayerText(game, fromRoomId, playerTurns);
    if (!transition) return mapUpdate;

    if (
        mapUpdate?.levelTransition?.toLevelId === transition.toLevelId &&
        mapUpdate.levelTransition.toRoomId === transition.toRoomId
    ) {
        return mapUpdate;
    }

    const move = slots.map((slot) => ({
        slot: String(slot),
        locationId: transition.toRoomId
    }));
    return {
        ...mapUpdate,
        reveal: [{ roomId: transition.toRoomId }, ...(mapUpdate?.reveal ?? [])],
        move,
        levelTransition: {
            fromRoomId,
            toLevelId: transition.toLevelId,
            toRoomId: transition.toRoomId
        }
    };
}

function resolveMapUpdateForBookkeeping(
    game: GameRecord,
    diff: BookkeepingDiff,
    narrative: string | undefined,
    threadId: string,
    options?: ApplyBookkeepingOptions
): MapUpdate | undefined {
    if (options?.oocOnlyBeat) return undefined;
    if (!game.dnd.explorationMap) return diff.mapUpdate;

    const validated = options?.validatedMovement;
    let mapUpdate: MapUpdate | undefined;

    if (validated?.status === 'accepted') {
        mapUpdate = mergeValidatedMovementMapUpdate(validated, diff.mapUpdate);
    } else if (validated?.status === 'rejected') {
        mapUpdate = stripMovementFromMapUpdate(diff.mapUpdate);
    } else {
        mapUpdate = diff.mapUpdate;
        if (options?.playerTurns?.trim() || narrative?.trim()) {
            mapUpdate = stripMovementFromMapUpdate(mapUpdate);
        }
    }

    if (isBlueprintMode(game)) {
        if (validated?.status === 'none' || validated === undefined || narrative?.trim() || options?.playerTurns?.trim()) {
            mapUpdate = rejectUnknownDiscoverInBlueprintMode(game, mapUpdate);
        }
        mapUpdate = applyInferredLevelTransition(game, mapUpdate, threadId, options?.playerTurns);
    } else if (validated?.status === 'none' && (narrative?.trim() || options?.playerTurns?.trim())) {
        mapUpdate = stripMovementFromMapUpdate(mapUpdate);
    }

    if (shouldRejectBookkeepingLevelTransition(options?.playerTurns, mapUpdate, validated)) {
        mapUpdate = { ...mapUpdate, levelTransition: undefined };
    }

    return mapUpdate;
}

function stripMovementFromMapUpdate(mapUpdate: MapUpdate | undefined): MapUpdate | undefined {
    if (!mapUpdate) return undefined;
    return {
        ...mapUpdate,
        move: undefined,
        reveal: undefined,
        levelTransition: undefined,
        discover: undefined
    };
}

export function applyValidatedPlayerMovement(
    game: GameRecord,
    validated: PlayerMovementResolutionAccepted,
    witnessingSlots: number[],
    sceneText?: string
): void {
    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!game.dnd.explorationMap) return;

    const slotKeys = witnessingSlots.map(String);
    if (isBlueprintMode(game) && hasBlueprintMapUpdateContent(validated.mapUpdate)) {
        applyBlueprintMapUpdate(game, validated.mapUpdate, slotKeys, sceneText);
    } else if (hasMapUpdateContent(validated.mapUpdate)) {
        applyMapUpdate(game.dnd.explorationMap, validated.mapUpdate, witnessingSlots, sceneText);
    }
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        if (game.dnd.explorationMap) {
            prepareExplorationMapForRender(game.dnd.explorationMap);
        }
    }
}

export function applyBookkeepingDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    now: number,
    threadId: string,
    options?: ApplyBookkeepingOptions
): void {
    const sheets = { ...game.dnd.sheets };
    for (const delta of diff.deltas) {
        const key = resolveSheetKey(sheets, delta.sheetId);
        if (key) {
            sheets[key] = applySheetDelta(normalizeCharacterSheet(sheets[key]!), delta);
        }
    }
    game.dnd.sheets = sheets;

    for (const ev of diff.events) {
        game.dnd.log.recentEvents.push({
            t: now,
            kind: ev.kind,
            text: ev.text,
            actors: ev.actors,
            threadId
        });
    }

    if (diff.visualEntities?.length && !options?.oocOnlyBeat) {
        game.dnd.visualRegistry = mergeVisualEntities(
            game.dnd.visualRegistry,
            diff.visualEntities,
            now
        );
    }

    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!scenario || !scenarioUsesBlueprintLevels(scenario) || !game.dnd.campaignLevels) {
        ensureExplorationMap(game, scenario?.startingLocation);
    }
    if (game.dnd.explorationMap) {
        const mapUpdate = resolveMapUpdateForBookkeeping(
            game,
            diff,
            options?.narrative,
            threadId,
            options
        );
        const witnessingSlots = slotsWitnessingThread(game, threadId);
        const sceneText = [options?.playerTurns, options?.narrative].filter(Boolean).join('\n');
        if (isBlueprintMode(game) && hasBlueprintMapUpdateContent(mapUpdate)) {
            applyBlueprintMapUpdate(game, mapUpdate!, witnessingSlots.map(String), sceneText);
        } else if (hasMapUpdateContent(mapUpdate)) {
            applyMapUpdate(game.dnd.explorationMap, mapUpdate!, witnessingSlots, sceneText);
        }
    }
    if (scenario) {
        hydrateCampaignLevels(game, scenario);
        if (game.dnd.explorationMap) {
            prepareExplorationMapForRender(game.dnd.explorationMap);
        }
    }

    if (
        diff.partyRegroup &&
        shouldApplyBookkeepingPartyRegroup(
            game,
            options?.narrative ?? '',
            options?.playerTurns ?? ''
        )
    ) {
        applyPartyRegroup(game, now, 'The party regroups.');
    }

    if (diff.objectiveUpdate) {
        const progress = ensureObjectiveProgress(game.dnd, scenario);
        game.dnd.objectiveProgress = applyObjectiveUpdate(
            progress,
            scenario,
            diff.objectiveUpdate
        );
    }
}

export { shareExplorationOnPartyRegroup };
