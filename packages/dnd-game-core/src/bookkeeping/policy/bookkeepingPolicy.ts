import type { BookkeepingDiff, SheetDelta } from '../schema';
import { filterBookkeepingXp } from './filterBookkeepingXp';
import { filterPendingLevelUpDeltas } from './filterPendingLevelUpDeltas';
import { allScenarioObjectiveIds, isValidObjectiveId } from '../../scenario/objectiveProgress';
import { resolveSheetKey } from '../../sheet/sheetKeys';
import { normalizeSpellSlots, slotLevelKey } from '../../spell/spellSlots';
import { getScenarioById } from '../../scenario/scenarios';
import type { CharacterSheet, ChatMessage, GameRecord, Scenario } from '../../types';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import { isPartyRegroupAuthorized } from '../apply/partyRegroupBookkeeping';
import { isBlueprintMode } from '../../level/levelState';
import { normalizeBeatPlanDefeatedEntities } from '../../sheet/combat/combatDefeatSync';
import { pcAttackRollCount } from '../../turn/combat/combatBeatPlanUtils';
import { connectionKey } from '../../map/directions/mapDirections';
import { stripMovementFromMapUpdate } from '../../map/core/stripMovementFromMapUpdate';
import { mergeDoorStates, normalizeBeatPlanDoorStates } from '../../turn/doors/applyDoorStatesFromBeatPlan';
import { inferDoorStatesForBeatPlanMovement } from '../../turn/doors/inferDoorStatesForBeatPlanMovement';
import { resolveDoorLifecycle } from '../../turn/finalize/doorLifecycle';
import type { ResolvedRoll } from '../../dice/resolveRolls';

const GARBAGE_CUSTOM_OBJECTIVE = /^(?:objective|quest|goal|mission|task)s?$/i;

type ObjectiveUpdate = NonNullable<BookkeepingDiff['objectiveUpdate']>;
type EntityStateEntry = NonNullable<NonNullable<BookkeepingDiff['mapUpdate']>['entityStates']>[number];
type SpellCast = NonNullable<PlayerBeatPlan['spellCasts']>[number];

export interface EnforceBookkeepingPolicyOptions {
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    userBatch?: ChatMessage[];
    anchorSlot?: number;
    resolvedRolls?: ResolvedRoll[];
}

export interface BookkeepingPolicyStats {
    strippedSpellSlotUses: number;
    strippedPartyRegroup: boolean;
    strippedBlueprintMovement: boolean;
    sanitizedObjective: boolean;
    mergedBeatPlanDoorStates: number;
    mergedBeatPlanSpellSlotUses: number;
    strippedUnauthorizedDefeats: number;
    strippedPendingLevelUpFields: number;
    strippedOocObjectiveCompletion: boolean;
}

function resolveBeatPlanForDoorMerge(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot?: number,
    resolvedRolls?: ResolvedRoll[]
): PlayerBeatPlan {
    if (anchorSlot == null) return beatPlan;
    return resolveDoorLifecycle(game, beatPlan, {
        phase: 'bookkeeping',
        presentSlots: [anchorSlot],
        anchorSlot,
        resolvedRolls
    }).plan;
}

function plannedDoorStatesFromBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot?: number
): ReturnType<typeof mergeDoorStates> {
    const inferred = anchorSlot != null ? inferDoorStatesForBeatPlanMovement(game, beatPlan.movement, anchorSlot) : [];
    return mergeDoorStates(inferred, normalizeBeatPlanDoorStates(game, beatPlan.doorStates));
}

function mergeBeatPlanDoorStatesIntoDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot?: number,
    resolvedRolls?: ResolvedRoll[],
    oocOnlyBeat?: boolean
): { diff: BookkeepingDiff; merged: number } {
    const mergedPlan = resolveBeatPlanForDoorMerge(game, beatPlan, anchorSlot, resolvedRolls);
    const planned = plannedDoorStatesFromBeatPlan(game, mergedPlan, anchorSlot);
    if (planned.length === 0) return { diff, merged: 0 };

    if (oocOnlyBeat) {
        return {
            diff: {
                ...diff,
                mapUpdate: {
                    ...(diff.mapUpdate ?? {}),
                    doorStates: planned
                }
            },
            merged: planned.length
        };
    }

    const existing = diff.mapUpdate?.doorStates ?? [];
    const existingKeys = new Set(existing.map(d => connectionKey(d.from.trim(), d.to.trim())));
    const injected = planned.filter(d => !existingKeys.has(connectionKey(d.from, d.to))).length;
    const merged = mergeDoorStates(planned, existing);
    return {
        diff: {
            ...diff,
            mapUpdate: {
                ...(diff.mapUpdate ?? {}),
                doorStates: merged
            }
        },
        merged: injected
    };
}

function mapUpdateHasBlueprintMovement(mapUpdate: NonNullable<BookkeepingDiff['mapUpdate']>): boolean {
    return (
        (mapUpdate.move?.length ?? 0) > 0 ||
        (mapUpdate.discover?.length ?? 0) > 0 ||
        (mapUpdate.reveal?.length ?? 0) > 0 ||
        mapUpdate.levelTransition !== undefined
    );
}

function stripBlueprintMovementFields(
    diff: BookkeepingDiff,
    game: GameRecord
): { diff: BookkeepingDiff; stripped: boolean } {
    if (!isBlueprintMode(game) || !diff.mapUpdate) return { diff, stripped: false };
    if (!mapUpdateHasBlueprintMovement(diff.mapUpdate)) return { diff, stripped: false };
    return {
        diff: { ...diff, mapUpdate: stripMovementFromMapUpdate(diff.mapUpdate) },
        stripped: true
    };
}

function filterEntityStates(
    diff: BookkeepingDiff,
    entityStates: EntityStateEntry[],
    allowDefeated: (entityId: string) => boolean
): { diff: BookkeepingDiff; stripped: number } {
    const kept = entityStates.filter(entry => entry.state !== 'defeated' || allowDefeated(entry.entityId.trim()));
    const stripped = entityStates.length - kept.length;
    if (stripped === 0) return { diff, stripped: 0 };
    return {
        diff: {
            ...diff,
            mapUpdate: {
                ...(diff.mapUpdate ?? {}),
                entityStates: kept.length > 0 ? kept : undefined
            }
        },
        stripped
    };
}

function sheetKeysMatch(sheets: Record<string, CharacterSheet>, a: string, b: string): boolean {
    const keyA = resolveSheetKey(sheets, a) ?? a;
    const keyB = resolveSheetKey(sheets, b) ?? b;
    return keyA === keyB;
}

function beatPlanAuthorizesSpellSlot(
    beatPlan: PlayerBeatPlan,
    sheets: Record<string, CharacterSheet>,
    sheetId: string,
    slotLevel: number | undefined
): boolean {
    const casts = beatPlan.spellCasts ?? [];
    if (casts.length === 0) return false;
    return casts.some(c => {
        if (!sheetKeysMatch(sheets, c.sheetId, sheetId)) return false;
        if (slotLevel === undefined) return true;
        return c.spellLevel === slotLevel;
    });
}

function deltaHasSpellSlotUse(
    sheets: Record<string, CharacterSheet>,
    delta: SheetDelta,
    sheetKey: string,
    spellLevel: number
): boolean {
    const deltaKey = resolveSheetKey(sheets, delta.sheetId);
    if (deltaKey !== sheetKey || !delta.spellSlotUse) return false;
    return delta.spellSlotUse.level === spellLevel;
}

function sheetHasAvailableSpellSlot(sheet: CharacterSheet, level: number): boolean {
    const entry = normalizeSpellSlots(sheet.spellSlots).byLevel[slotLevelKey(level)];
    return Boolean(entry && entry.max > 0 && entry.used < entry.max);
}

function withoutSpellSlotUse(delta: SheetDelta): SheetDelta {
    const { spellSlotUse: _removed, ...rest } = delta;
    return rest as SheetDelta;
}

function sanitizeUnauthorizedSpellSlotDelta(
    delta: SheetDelta,
    sheets: Record<string, CharacterSheet>,
    beatPlan: PlayerBeatPlan
): { delta: SheetDelta; stripped: number } {
    if (!delta.spellSlotUse || delta.longRest) {
        return { delta, stripped: 0 };
    }

    const level = delta.spellSlotUse.level;
    const key = resolveSheetKey(sheets, delta.sheetId);
    const sheet = key ? sheets[key] : undefined;

    if (!beatPlanAuthorizesSpellSlot(beatPlan, sheets, String(delta.sheetId), level)) {
        return { delta: withoutSpellSlotUse(delta), stripped: 1 };
    }
    if (sheet && !sheetHasAvailableSpellSlot(sheet, level)) {
        return { delta: withoutSpellSlotUse(delta), stripped: 1 };
    }
    return { delta, stripped: 0 };
}

function upsertSpellSlotDelta(
    deltas: SheetDelta[],
    sheets: Record<string, CharacterSheet>,
    sheetKey: string,
    spellSlotUse: { level: number; count: 1 }
): void {
    const idx = deltas.findIndex(d => resolveSheetKey(sheets, d.sheetId) === sheetKey);
    if (idx >= 0) {
        deltas[idx] = { ...deltas[idx]!, spellSlotUse };
    } else {
        deltas.push({ sheetId: sheetKey, spellSlotUse });
    }
}

function mergeSingleSpellCastIntoDeltas(
    cast: SpellCast,
    sheets: Record<string, CharacterSheet>,
    deltas: SheetDelta[]
): boolean {
    const sheetKey = resolveSheetKey(sheets, cast.sheetId);
    if (!sheetKey) return false;

    if (deltas.some(d => deltaHasSpellSlotUse(sheets, d, sheetKey, cast.spellLevel))) {
        return false;
    }

    const sheet = sheets[sheetKey]!;
    if (!sheetHasAvailableSpellSlot(sheet, cast.spellLevel)) return false;

    upsertSpellSlotDelta(deltas, sheets, sheetKey, { level: cast.spellLevel, count: 1 });
    return true;
}

/** Inject spellSlotUse from beat plan when bookkeeping omitted it (structured JSON only). */
function mergeBeatPlanSpellCastsIntoDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan
): { diff: BookkeepingDiff; merged: number } {
    const casts = beatPlan.spellCasts ?? [];
    if (casts.length === 0) return { diff, merged: 0 };

    const sheets = game.dnd.sheets;
    const deltas = [...diff.deltas];
    let merged = 0;

    for (const cast of casts) {
        if (mergeSingleSpellCastIntoDeltas(cast, sheets, deltas)) {
            merged += 1;
        }
    }

    if (merged === 0) return { diff, merged: 0 };
    return { diff: { ...diff, deltas }, merged };
}

function stripUnauthorizedSpellSlotUses(
    diff: BookkeepingDiff,
    sheets: Record<string, CharacterSheet>,
    beatPlan: PlayerBeatPlan
): { diff: BookkeepingDiff; stripped: number } {
    let stripped = 0;
    const deltas = diff.deltas.map(delta => {
        const result = sanitizeUnauthorizedSpellSlotDelta(delta, sheets, beatPlan);
        stripped += result.stripped;
        return result.delta;
    });
    return {
        diff: stripped > 0 ? { ...diff, deltas } : diff,
        stripped
    };
}

function collectExistingObjectiveRevealIds(update: ObjectiveUpdate): Set<string> {
    return new Set([...(update.objectiveRevealIds ?? []), ...(update.objectiveReveal ? [update.objectiveReveal] : [])]);
}

function partitionCustomObjectivesByCatalog(
    customObjectivesAdd: NonNullable<ObjectiveUpdate['customObjectivesAdd']>,
    catalogIds: Set<string>
): {
    revealIds: Set<string>;
    remainingCustom: NonNullable<ObjectiveUpdate['customObjectivesAdd']>;
} {
    const revealIds = new Set<string>();
    const remainingCustom = [];

    for (const entry of customObjectivesAdd) {
        const id = entry.id.trim();
        if (id && catalogIds.has(id)) {
            revealIds.add(id);
        } else {
            remainingCustom.push(entry);
        }
    }

    return { revealIds, remainingCustom };
}

/** When bookkeeping uses customObjectivesAdd with a scenario catalog id, normalize to objectiveRevealIds. */
function convertCustomObjectivesToScenarioReveals(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update?.customObjectivesAdd?.length || !scenario) return diff;

    const catalogIds = new Set(allScenarioObjectiveIds(scenario));
    const revealIds = collectExistingObjectiveRevealIds(update);
    const { revealIds: fromCustom, remainingCustom } = partitionCustomObjectivesByCatalog(
        update.customObjectivesAdd,
        catalogIds
    );
    for (const id of fromCustom) revealIds.add(id);

    if (
        revealIds.size === (update.objectiveRevealIds?.length ?? 0) + (update.objectiveReveal ? 1 : 0) &&
        remainingCustom.length === update.customObjectivesAdd.length
    ) {
        return diff;
    }

    return {
        ...diff,
        objectiveUpdate: {
            ...update,
            objectiveReveal: update.objectiveReveal ?? [...revealIds][0],
            objectiveRevealIds: revealIds.size > 0 ? [...revealIds] : update.objectiveRevealIds,
            customObjectivesAdd: remainingCustom.length > 0 ? remainingCustom : undefined
        }
    };
}

function objectiveUpdateHasContent(update: ObjectiveUpdate): boolean {
    return Boolean(
        update.objectiveReveal ||
        (update.objectiveRevealIds?.length ?? 0) > 0 ||
        (update.customObjectivesAdd?.length ?? 0) > 0 ||
        update.primaryComplete ||
        update.subquestComplete ||
        (update.subquestCompleteIds?.length ?? 0) > 0 ||
        update.scenarioFailed
    );
}

function stripInvalidObjectiveReveal(
    update: ObjectiveUpdate,
    scenario: Scenario
): { update: ObjectiveUpdate; changed: boolean } {
    if (!update.objectiveReveal || isValidObjectiveId(scenario, update.objectiveReveal)) {
        return { update, changed: false };
    }
    return { update: { ...update, objectiveReveal: undefined }, changed: true };
}

function stripInvalidObjectiveRevealIds(
    update: ObjectiveUpdate,
    scenario: Scenario
): { update: ObjectiveUpdate; changed: boolean } {
    const revealIds = (update.objectiveRevealIds ?? []).filter(id => isValidObjectiveId(scenario, id));
    if (revealIds.length === (update.objectiveRevealIds ?? []).length) {
        return { update, changed: false };
    }
    return {
        update: {
            ...update,
            objectiveRevealIds: revealIds.length > 0 ? revealIds : undefined
        },
        changed: true
    };
}

function stripGarbageCustomObjectives(update: ObjectiveUpdate): { update: ObjectiveUpdate; changed: boolean } {
    const customs = (update.customObjectivesAdd ?? []).filter(
        entry => !GARBAGE_CUSTOM_OBJECTIVE.test(entry.title.trim())
    );
    if (customs.length === (update.customObjectivesAdd ?? []).length) {
        return { update, changed: false };
    }
    return {
        update: {
            ...update,
            customObjectivesAdd: customs.length > 0 ? customs : undefined
        },
        changed: true
    };
}

function sanitizeObjectiveUpdate(diff: BookkeepingDiff, scenario: Scenario | undefined): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update || !scenario) return diff;

    let next = update;
    let changed = false;

    for (const step of [
        () => stripInvalidObjectiveReveal(next, scenario),
        () => stripInvalidObjectiveRevealIds(next, scenario),
        () => stripGarbageCustomObjectives(next)
    ]) {
        const result = step();
        next = result.update;
        changed ||= result.changed;
    }

    if (!changed) return diff;
    return {
        ...diff,
        objectiveUpdate: objectiveUpdateHasContent(next) ? next : undefined
    };
}

function stripPartyRegroupUnlessAuthorized(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan,
    game: GameRecord
): { diff: BookkeepingDiff; stripped: boolean } {
    if (!diff.partyRegroup) return { diff, stripped: false };
    if (isPartyRegroupAuthorized(beatPlan, game)) return { diff, stripped: false };
    const { partyRegroup: _removed, ...rest } = diff;
    return { diff: rest, stripped: true };
}

function allowDefeatedForOocBeat(game: GameRecord, entityStates: EntityStateEntry[]): (entityId: string) => boolean {
    const defeatedIds = entityStates.filter(entry => entry.state === 'defeated').map(entry => entry.entityId);
    const allowed = new Set(normalizeBeatPlanDefeatedEntities(game, defeatedIds));
    return id => allowed.has(id);
}

function allowDefeatedForCombatBeat(beatPlan: PlayerBeatPlan): {
    skipFiltering: boolean;
    allowDefeated: (entityId: string) => boolean;
} {
    const authorized = new Set((beatPlan.defeatedEntities ?? []).map(id => id.trim()));
    const allowDefeatsFromBookkeeping = authorized.size > 0 || pcAttackRollCount(beatPlan) > 0;
    if (allowDefeatsFromBookkeeping && authorized.size === 0) {
        return { skipFiltering: true, allowDefeated: () => true };
    }
    if (allowDefeatsFromBookkeeping) {
        return { skipFiltering: false, allowDefeated: id => authorized.has(id) };
    }
    return { skipFiltering: false, allowDefeated: () => false };
}

function stripUnauthorizedDefeatedEntities(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan,
    game: GameRecord,
    oocOnlyBeat?: boolean
): { diff: BookkeepingDiff; stripped: number } {
    const entityStates = diff.mapUpdate?.entityStates;
    if (!entityStates?.length) return { diff, stripped: 0 };

    if (oocOnlyBeat) {
        return filterEntityStates(diff, entityStates, allowDefeatedForOocBeat(game, entityStates));
    }

    const { skipFiltering, allowDefeated } = allowDefeatedForCombatBeat(beatPlan);
    if (skipFiltering) return { diff, stripped: 0 };

    return filterEntityStates(diff, entityStates, allowDefeated);
}

function applyObjectivePolicy(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): { diff: BookkeepingDiff; sanitized: boolean } {
    const beforeObjective = JSON.stringify(diff.objectiveUpdate);
    let next = sanitizeObjectiveUpdate(diff, scenario);
    next = convertCustomObjectivesToScenarioReveals(next, scenario);
    return {
        diff: next,
        sanitized: JSON.stringify(next.objectiveUpdate) !== beforeObjective
    };
}

/**
 * WWIK beats must not mutate objectives. Plain OOC beats may reveal/check off
 * subquests but cannot win or fail the campaign via primaryComplete/scenarioFailed.
 */
export function stripOocObjectiveCompletions(
    diff: BookkeepingDiff,
    options: { oocOnlyBeat?: boolean; oocKnowledgeBeat?: boolean }
): { diff: BookkeepingDiff; stripped: boolean } {
    const update = diff.objectiveUpdate;
    if (!update) return { diff, stripped: false };

    if (options.oocKnowledgeBeat) {
        if (!objectiveUpdateHasContent(update)) return { diff, stripped: false };
        return {
            diff: { ...diff, objectiveUpdate: undefined },
            stripped: true
        };
    }

    if (options.oocOnlyBeat) {
        if (!update.primaryComplete && !update.scenarioFailed && !update.failureConditionId) {
            return { diff, stripped: false };
        }
        const { primaryComplete: _p, scenarioFailed: _f, failureConditionId: _fc, ...rest } = update;
        const nextUpdate = objectiveUpdateHasContent(rest as ObjectiveUpdate) ? (rest as ObjectiveUpdate) : undefined;
        return {
            diff: { ...diff, objectiveUpdate: nextUpdate },
            stripped: true
        };
    }

    return { diff, stripped: false };
}

function createEmptyPolicyStats(): BookkeepingPolicyStats {
    return {
        strippedSpellSlotUses: 0,
        strippedPartyRegroup: false,
        strippedBlueprintMovement: false,
        sanitizedObjective: false,
        mergedBeatPlanDoorStates: 0,
        mergedBeatPlanSpellSlotUses: 0,
        strippedUnauthorizedDefeats: 0,
        strippedPendingLevelUpFields: 0,
        strippedOocObjectiveCompletion: false
    };
}

/** Validate and normalize bookkeeping JSON; no narrative regex repair. */
export function enforceBookkeepingPolicy(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    options: EnforceBookkeepingPolicyOptions = {}
): { diff: BookkeepingDiff; stats: BookkeepingPolicyStats } {
    const scenario = getScenarioById(game.dnd.scenarioId);

    let next = diff;
    const stats = createEmptyPolicyStats();

    const spell = stripUnauthorizedSpellSlotUses(next, game.dnd.sheets, beatPlan);
    next = spell.diff;
    stats.strippedSpellSlotUses = spell.stripped;

    const spellMerge = mergeBeatPlanSpellCastsIntoDiff(next, game, beatPlan);
    next = spellMerge.diff;
    stats.mergedBeatPlanSpellSlotUses = spellMerge.merged;

    const regroup = stripPartyRegroupUnlessAuthorized(next, beatPlan, game);
    next = regroup.diff;
    stats.strippedPartyRegroup = regroup.stripped;

    const blueprint = stripBlueprintMovementFields(next, game);
    next = blueprint.diff;
    stats.strippedBlueprintMovement = blueprint.stripped;

    const doorMerge = mergeBeatPlanDoorStatesIntoDiff(
        next,
        game,
        beatPlan,
        options.anchorSlot,
        options.resolvedRolls,
        options.oocOnlyBeat
    );
    next = doorMerge.diff;
    stats.mergedBeatPlanDoorStates = doorMerge.merged;

    const objective = applyObjectivePolicy(next, scenario);
    next = objective.diff;
    stats.sanitizedObjective = objective.sanitized;

    const oocObjectives = stripOocObjectiveCompletions(next, {
        oocOnlyBeat: options.oocOnlyBeat,
        oocKnowledgeBeat: options.oocKnowledgeBeat
    });
    next = oocObjectives.diff;
    stats.strippedOocObjectiveCompletion = oocObjectives.stripped;
    if (oocObjectives.stripped) {
        stats.sanitizedObjective = true;
    }

    next = filterBookkeepingXp(next, { oocOnlyBeat: options.oocOnlyBeat });

    const pendingFilter = filterPendingLevelUpDeltas(next, game);
    next = pendingFilter.diff;
    stats.strippedPendingLevelUpFields = pendingFilter.stripped;

    const defeatStrip = stripUnauthorizedDefeatedEntities(next, beatPlan, game, options.oocOnlyBeat);
    next = defeatStrip.diff;
    stats.strippedUnauthorizedDefeats = defeatStrip.stripped;

    return { diff: next, stats };
}
