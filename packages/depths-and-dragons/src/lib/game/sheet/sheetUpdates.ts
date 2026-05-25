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
import { getScenarioById } from '../scenario/scenarios';
import { applyObjectiveUpdate, ensureObjectiveProgress } from '../scenario/objectiveProgress';
import {
    applyBlueprintMapUpdate,
    rejectUnknownDiscoverInBlueprintMode
} from '../level/applyBlueprintMapUpdate';
import { inferTravelDirection } from '../map/mapDirections';
import {
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent,
    hydrateCampaignLevels,
    isBlueprintMode,
    scenarioUsesBlueprintLevels
} from '../level/levelState';
import { inferBlueprintMapUpdate } from '../level/inferBlueprintMapUpdate';
import {
    bookkeepingHadMeaningfulMove,
    inferMapUpdate,
    inferMovingWitnessSlots,
    mergeMapUpdates
} from '../map/inferMapUpdate';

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
}

function shouldRejectBookkeepingLevelTransition(
    playerTurns: string | undefined,
    mapUpdate: MapUpdate | undefined
): boolean {
    if (!mapUpdate?.levelTransition || !playerTurns?.trim()) return false;
    if (
        hasBlueprintTownIntent(playerTurns) ||
        hasBlueprintAscendIntent(playerTurns) ||
        hasBlueprintDescendIntent(playerTurns)
    ) {
        return false;
    }
    return Boolean(inferTravelDirection(playerTurns));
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

    const witnessingSlots = slotsWitnessingThread(game, threadId);
    let mapUpdate = diff.mapUpdate;
    const playerTurns = options?.playerTurns;
    if (isBlueprintMode(game)) {
        const blueprintInferred = inferBlueprintMapUpdate({
            game,
            narrative: narrative ?? '',
            playerTurns,
            witnessingSlots,
            bookkeepingMapUpdate: diff.mapUpdate,
            sheets: game.dnd.sheets
        });
        if (blueprintInferred) {
            mapUpdate = {
                ...mapUpdate,
                reveal: [...(mapUpdate?.reveal ?? []), ...(blueprintInferred.reveal ?? [])],
                move: blueprintInferred.levelTransition
                    ? blueprintInferred.move
                    : blueprintInferred.move?.length
                      ? blueprintInferred.move
                      : mapUpdate?.move,
                levelTransition: blueprintInferred.levelTransition ?? mapUpdate?.levelTransition,
                doorStates: mapUpdate?.doorStates ?? blueprintInferred.doorStates,
                present: mapUpdate?.present ?? blueprintInferred.present,
                clearPresent: mapUpdate?.clearPresent ?? blueprintInferred.clearPresent,
                landmarks: mapUpdate?.landmarks ?? blueprintInferred.landmarks,
                entityStates: mapUpdate?.entityStates ?? blueprintInferred.entityStates,
                discover: undefined
            };
        } else if (narrative?.trim() || playerTurns?.trim()) {
            mapUpdate = rejectUnknownDiscoverInBlueprintMode(game, mapUpdate);
        }
    } else if (narrative?.trim() || playerTurns?.trim()) {
        const inferred = inferMapUpdate({
            map: game.dnd.explorationMap,
            narrative: narrative ?? '',
            eventTexts: diff.events.map((e) => ({ kind: e.kind, text: e.text })),
            witnessingSlots,
            playerTurns,
            sheets: game.dnd.sheets,
            bookkeepingHadMove: bookkeepingHadMeaningfulMove(
                game.dnd.explorationMap,
                diff.mapUpdate?.move,
                diff.mapUpdate?.discover
            )
        });
        mapUpdate = mergeMapUpdates(mapUpdate, inferred, game.dnd.explorationMap);
    }

    if (mapUpdate?.move?.length && witnessingSlots.length > 1) {
        const movementText = [playerTurns, narrative].filter(Boolean).join('\n');
        const movingSlots = inferMovingWitnessSlots(
            movementText,
            witnessingSlots,
            game.dnd.sheets
        );
        if (movingSlots.length < witnessingSlots.length) {
            const movingKeys = new Set(movingSlots.map(String));
            mapUpdate = {
                ...mapUpdate,
                move: mapUpdate.move!.filter((m) => movingKeys.has(m.slot))
            };
        }
    }

    if (isBlueprintMode(game) && !mapUpdate?.move?.length && mapUpdate) {
        mapUpdate = rejectUnknownDiscoverInBlueprintMode(game, mapUpdate);
    } else if (isBlueprintMode(game) && mapUpdate?.move?.length) {
        mapUpdate = rejectUnknownDiscoverInBlueprintMode(game, mapUpdate);
        const reveal = [...(mapUpdate.reveal ?? [])];
        const known = new Set(
            game.dnd.campaignLevels
                ? Object.values(game.dnd.campaignLevels.levelsById).flatMap((l) =>
                      l.blueprint.rooms.map((r) => r.id)
                  )
                : []
        );
        for (const move of mapUpdate.move) {
            const roomId = move.locationId.trim();
            if (roomId && known.has(roomId)) {
                reveal.push({ roomId, slot: move.slot });
            }
        }
        mapUpdate = { ...mapUpdate, reveal, discover: undefined };
    }

    if (shouldRejectBookkeepingLevelTransition(playerTurns, mapUpdate)) {
        mapUpdate = { ...mapUpdate, levelTransition: undefined };
    }

    return mapUpdate;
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
        if (hasMapUpdateContent(mapUpdate)) {
            const witnessingSlots = slotsWitnessingThread(game, threadId);
            const sceneText = [options?.playerTurns, options?.narrative].filter(Boolean).join('\n');
            if (isBlueprintMode(game)) {
                applyBlueprintMapUpdate(
                    game,
                    mapUpdate,
                    witnessingSlots.map(String),
                    sceneText
                );
            } else {
                applyMapUpdate(game.dnd.explorationMap, mapUpdate, witnessingSlots, sceneText);
            }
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
