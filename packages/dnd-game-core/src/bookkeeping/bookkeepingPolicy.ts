import type { BookkeepingDiff, SheetDelta } from './bookkeeping';
import { filterBookkeepingXp } from './filterBookkeepingXp';
import { allScenarioObjectiveIds, isValidObjectiveId } from '../scenario/objectiveProgress';
import { resolveSheetKey } from '../sheet/sheetKeys';
import { normalizeSpellSlots, slotLevelKey } from '../spell/spellSlots';
import { getScenarioById } from '../scenario/scenarios';
import type { CharacterSheet, ChatMessage, GameRecord, Scenario } from '../types';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import { isPartyRegroupAuthorized } from './partyRegroupBookkeeping';
import { isBlueprintMode } from '../level/levelState';
import { normalizeBeatPlanDefeatedEntities } from '../sheet/combatDefeatSync';
import { pcAttackRollCount } from '../turn/combatBeatPlanUtils';
import { connectionKey } from '../map/mapDirections';
import {
    mergeDoorStates,
    normalizeBeatPlanDoorStates
} from '../turn/applyDoorStatesFromBeatPlan';
import { inferDoorStatesForBeatPlanMovement } from '../turn/inferDoorStatesForBeatPlanMovement';
import { mergeDoorStatesIntoBeatPlan } from '../turn/doorStateSync';
import type { ResolvedRoll } from '../dice/resolveRolls';
const GARBAGE_CUSTOM_OBJECTIVE = /^(?:objective|quest|goal|mission|task)s?$/i;

export interface EnforceBookkeepingPolicyOptions {
    oocOnlyBeat?: boolean;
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
}

function mergeBeatPlanDoorStatesIntoDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot?: number,
    resolvedRolls?: ResolvedRoll[]
): { diff: BookkeepingDiff; merged: number } {
    const mergedPlan =
        anchorSlot != null
            ? mergeDoorStatesIntoBeatPlan(game, beatPlan, anchorSlot, resolvedRolls).plan
            : beatPlan;
    const inferred =
        anchorSlot != null
            ? inferDoorStatesForBeatPlanMovement(game, mergedPlan.movement, anchorSlot)
            : [];
    const planned = mergeDoorStates(
        inferred,
        normalizeBeatPlanDoorStates(game, mergedPlan.doorStates)
    );
    if (planned.length === 0) return { diff, merged: 0 };

    const existing = diff.mapUpdate?.doorStates ?? [];
    const existingKeys = new Set(
        existing.map((d) => connectionKey(d.from.trim(), d.to.trim()))
    );
    const injected = planned.filter(
        (d) => !existingKeys.has(connectionKey(d.from, d.to))
    ).length;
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

function stripMovementFieldsFromMapUpdate(
    mapUpdate: BookkeepingDiff['mapUpdate']
): BookkeepingDiff['mapUpdate'] {
    if (!mapUpdate) return undefined;
    return {
        ...mapUpdate,
        move: undefined,
        reveal: undefined,
        discover: undefined,
        levelTransition: undefined
    };
}

function sheetKeysMatch(
    sheets: Record<string, CharacterSheet>,
    a: string,
    b: string
): boolean {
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
    return casts.some((c) => {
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
        const sheetKey = resolveSheetKey(sheets, cast.sheetId);
        if (!sheetKey) continue;

        if (deltas.some((d) => deltaHasSpellSlotUse(sheets, d, sheetKey, cast.spellLevel))) {
            continue;
        }

        const sheet = sheets[sheetKey]!;
        const entry =
            normalizeSpellSlots(sheet.spellSlots).byLevel[slotLevelKey(cast.spellLevel)];
        if (!entry || entry.max <= 0 || entry.used >= entry.max) continue;

        const spellSlotUse = { level: cast.spellLevel, count: 1 as const };
        const idx = deltas.findIndex(
            (d) => resolveSheetKey(sheets, d.sheetId) === sheetKey
        );
        if (idx >= 0) {
            deltas[idx] = { ...deltas[idx]!, spellSlotUse };
        } else {
            deltas.push({ sheetId: sheetKey, spellSlotUse });
        }
        merged += 1;
    }

    if (merged === 0) return { diff, merged: 0 };
    return { diff: { ...diff, deltas }, merged };
}

function stripUnauthorizedSpellSlotUses(
    diff: BookkeepingDiff,
    sheets: Record<string, import('../types').CharacterSheet>,
    beatPlan: PlayerBeatPlan
): { diff: BookkeepingDiff; stripped: number } {
    let stripped = 0;
    const deltas: SheetDelta[] = diff.deltas.map((delta) => {
        if (!delta.spellSlotUse) return delta;
        if (delta.longRest) return delta;

        const key = resolveSheetKey(sheets, delta.sheetId);
        const sheet = key ? sheets[key] : undefined;
        const level = delta.spellSlotUse.level;

        if (beatPlanAuthorizesSpellSlot(beatPlan, sheets, String(delta.sheetId), level)) {
            if (sheet) {
                const entry =
                    normalizeSpellSlots(sheet.spellSlots).byLevel[slotLevelKey(level)];
                if (!entry || entry.max <= 0 || entry.used >= entry.max) {
                    stripped += 1;
                    const { spellSlotUse: _removed, ...rest } = delta;
                    return rest as SheetDelta;
                }
            }
            return delta;
        }

        stripped += 1;
        const { spellSlotUse: _removed, ...rest } = delta;
        return rest as SheetDelta;
    });
    return {
        diff: stripped > 0 ? { ...diff, deltas } : diff,
        stripped
    };
}

/** When bookkeeping uses customObjectivesAdd with a scenario catalog id, normalize to objectiveRevealIds. */
function convertCustomObjectivesToScenarioReveals(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update?.customObjectivesAdd?.length || !scenario) return diff;

    const catalogIds = new Set(allScenarioObjectiveIds(scenario));
    const revealIds = new Set([
        ...(update.objectiveRevealIds ?? []),
        ...(update.objectiveReveal ? [update.objectiveReveal] : [])
    ]);
    const remainingCustom = [];

    for (const entry of update.customObjectivesAdd) {
        const id = entry.id.trim();
        if (id && catalogIds.has(id)) {
            revealIds.add(id);
        } else {
            remainingCustom.push(entry);
        }
    }

    if (
        revealIds.size ===
            (update.objectiveRevealIds?.length ?? 0) + (update.objectiveReveal ? 1 : 0) &&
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

function sanitizeObjectiveUpdate(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update || !scenario) return diff;

    let changed = false;
    const next = { ...update };

    if (update.objectiveReveal && !isValidObjectiveId(scenario, update.objectiveReveal)) {
        next.objectiveReveal = undefined;
        changed = true;
    }

    const revealIds = (update.objectiveRevealIds ?? []).filter((id) =>
        isValidObjectiveId(scenario, id)
    );
    if (revealIds.length !== (update.objectiveRevealIds ?? []).length) {
        next.objectiveRevealIds = revealIds.length > 0 ? revealIds : undefined;
        changed = true;
    }

    const customs = (update.customObjectivesAdd ?? []).filter(
        (entry) => !GARBAGE_CUSTOM_OBJECTIVE.test(entry.title.trim())
    );
    if (customs.length !== (update.customObjectivesAdd ?? []).length) {
        next.customObjectivesAdd = customs.length > 0 ? customs : undefined;
        changed = true;
    }

    if (!changed) return diff;
    const hasContent =
        next.objectiveReveal ||
        (next.objectiveRevealIds?.length ?? 0) > 0 ||
        (next.customObjectivesAdd?.length ?? 0) > 0 ||
        next.primaryComplete ||
        next.subquestComplete ||
        next.scenarioFailed;
    return {
        ...diff,
        objectiveUpdate: hasContent ? next : undefined
    };
}

function stripPartyRegroupUnlessAuthorized(
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan,
    game: GameRecord,
    userBatch?: ChatMessage[]
): { diff: BookkeepingDiff; stripped: boolean } {
    if (!diff.partyRegroup) return { diff, stripped: false };
    if (isPartyRegroupAuthorized(beatPlan, game)) return { diff, stripped: false };
    const { partyRegroup: _removed, ...rest } = diff;
    return { diff: rest, stripped: true };
}

function stripBlueprintMovementFields(
    diff: BookkeepingDiff,
    game: GameRecord
): { diff: BookkeepingDiff; stripped: boolean } {
    if (!isBlueprintMode(game) || !diff.mapUpdate) return { diff, stripped: false };
    const mu = diff.mapUpdate;
    const hadMovement =
        (mu.move?.length ?? 0) > 0 ||
        (mu.discover?.length ?? 0) > 0 ||
        (mu.reveal?.length ?? 0) > 0 ||
        mu.levelTransition !== undefined;
    if (!hadMovement) return { diff, stripped: false };
    return {
        diff: { ...diff, mapUpdate: stripMovementFieldsFromMapUpdate(mu) },
        stripped: true
    };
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
        const defeatedIds = entityStates
            .filter((entry) => entry.state === 'defeated')
            .map((entry) => entry.entityId);
        const allowed = new Set(normalizeBeatPlanDefeatedEntities(game, defeatedIds));
        const kept = entityStates.filter(
            (entry) => entry.state !== 'defeated' || allowed.has(entry.entityId.trim())
        );
        if (kept.length === entityStates.length) return { diff, stripped: 0 };
        return {
            diff: {
                ...diff,
                mapUpdate: {
                    ...(diff.mapUpdate ?? {}),
                    entityStates: kept.length > 0 ? kept : undefined
                }
            },
            stripped: entityStates.length - kept.length
        };
    }

    const authorized = new Set((beatPlan.defeatedEntities ?? []).map((id) => id.trim()));
    const allowDefeatsFromBookkeeping =
        authorized.size > 0 || pcAttackRollCount(beatPlan) > 0;
    if (allowDefeatsFromBookkeeping) {
        if (authorized.size === 0) return { diff, stripped: 0 };
        const kept = entityStates.filter(
            (entry) => entry.state !== 'defeated' || authorized.has(entry.entityId.trim())
        );
        if (kept.length === entityStates.length) return { diff, stripped: 0 };
        return {
            diff: {
                ...diff,
                mapUpdate: {
                    ...(diff.mapUpdate ?? {}),
                    entityStates: kept.length > 0 ? kept : undefined
                }
            },
            stripped: entityStates.length - kept.length
        };
    }

    const kept = entityStates.filter((entry) => entry.state !== 'defeated');
    if (kept.length === entityStates.length) return { diff, stripped: 0 };
    return {
        diff: {
            ...diff,
            mapUpdate: {
                ...(diff.mapUpdate ?? {}),
                entityStates: kept.length > 0 ? kept : undefined
            }
        },
        stripped: entityStates.length - kept.length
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
    const stats: BookkeepingPolicyStats = {
        strippedSpellSlotUses: 0,
        strippedPartyRegroup: false,
        strippedBlueprintMovement: false,
        sanitizedObjective: false,
        mergedBeatPlanDoorStates: 0,
        mergedBeatPlanSpellSlotUses: 0,
        strippedUnauthorizedDefeats: 0
    };

    const spell = stripUnauthorizedSpellSlotUses(next, game.dnd.sheets, beatPlan);
    next = spell.diff;
    stats.strippedSpellSlotUses = spell.stripped;

    const spellMerge = mergeBeatPlanSpellCastsIntoDiff(next, game, beatPlan);
    next = spellMerge.diff;
    stats.mergedBeatPlanSpellSlotUses = spellMerge.merged;

    const regroup = stripPartyRegroupUnlessAuthorized(next, beatPlan, game, options.userBatch);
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
        options.resolvedRolls
    );
    next = doorMerge.diff;
    stats.mergedBeatPlanDoorStates = doorMerge.merged;

    const beforeObjective = JSON.stringify(next.objectiveUpdate);
    next = sanitizeObjectiveUpdate(next, scenario);
    next = convertCustomObjectivesToScenarioReveals(next, scenario);
    stats.sanitizedObjective = JSON.stringify(next.objectiveUpdate) !== beforeObjective;

    next = filterBookkeepingXp(next, { oocOnlyBeat: options.oocOnlyBeat });

    const defeatStrip = stripUnauthorizedDefeatedEntities(
        next,
        beatPlan,
        game,
        options.oocOnlyBeat
    );
    next = defeatStrip.diff;
    stats.strippedUnauthorizedDefeats = defeatStrip.stripped;

    return { diff: next, stats };
}
