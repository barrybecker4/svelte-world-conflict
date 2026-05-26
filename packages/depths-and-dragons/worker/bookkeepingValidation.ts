import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import { narrativeDescribesAnyPcLeveledCast } from '../src/lib/game/bookkeeping/spellSlotBookkeeping';
import {
    diffIncludesObjectiveReveal,
    narrativeLikelyIntroducesHiddenObjective
} from '../src/lib/game/bookkeeping/objectiveBookkeeping';
import {
    hasMovementLanguage,
    inferDirectionFromLabel,
    inferTravelDirection,
    resolveDiscoverConnectDirection
} from '../src/lib/game/map/mapDirections';
import type { CharacterSheet, Scenario, ScenarioObjectiveProgress } from '../src/lib/game/types';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

export interface BookkeepingValidationContext {
    sheets?: Record<string, CharacterSheet>;
    /** spellSlotUse was removed because transcript did not back a PC cast */
    spellSlotUseFiltered?: boolean;
    /** Formatted player batch for map direction checks */
    playerTurns?: string;
    /** Recent chat on the thread for objective inference */
    priorObjectiveContext?: string;
    scenario?: Scenario;
    objectiveProgress?: ScenarioObjectiveProgress;
}

/** Light checks: log warnings when narrative likely changed state but deltas omit it. */
export function validateBookkeepingDiff(
    narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const hasHpDelta = diff.deltas.some((d) => d.hp?.current !== undefined || d.hp?.max !== undefined);
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);
    const hasXpDelta = diff.deltas.some((d) => d.xpAdd !== undefined || d.xp !== undefined);
    const hasLevelDelta = diff.deltas.some((d) => d.level !== undefined);
    const hasCurrencyDelta = diff.deltas.some(
        (d) =>
            d.goldAdd !== undefined ||
            d.gold !== undefined ||
            d.silverAdd !== undefined ||
            d.silver !== undefined
    );

    const hpMentions = /\bHP\s+\d+\s*\/\s*\d+/gi;
    if (hpMentions.test(narrative) && !hasHpDelta) {
        warnings.push({
            code: 'hp_mentioned_no_delta',
            message: 'Narrative mentions HP values but bookkeeping has no hp delta'
        });
    }

    const sheets = ctx.sheets ?? {};
    const pcCastInNarrative = narrativeDescribesAnyPcLeveledCast(sheets, narrative);
    if (
        pcCastInNarrative &&
        !hasSpellSlotUse &&
        !ctx.spellSlotUseFiltered &&
        !diff.deltas.some((d) => d.longRest)
    ) {
        warnings.push({
            code: 'spell_cast_no_slot_delta',
            message: 'Narrative describes a PC leveled spell cast but bookkeeping has no spellSlotUse'
        });
    }

    const xpAwardPatterns =
        /\b(\d+)\s*xp\b|\bexperience\s+points?\b|\beach\s+(?:gain|earn|receive)s?\s+\d+\s*xp\b|\blevel\s+up\b/gi;
    if (xpAwardPatterns.test(narrative) && !hasXpDelta) {
        warnings.push({
            code: 'xp_mentioned_no_delta',
            message: 'Narrative may award experience but bookkeeping has no xpAdd or xp delta'
        });
    }

    const levelConfirmPatterns =
        /\blevel\s+has\s+been\s+updated\b|\bupdated\s+to\s+level\s+\d+\b|\bnow\s+level\s+\d+\b|\bLevel:\s*\d+\b/i;
    if (levelConfirmPatterns.test(narrative) && !hasLevelDelta) {
        warnings.push({
            code: 'level_confirmed_no_delta',
            message: 'Narrative confirms a level change but bookkeeping has no level delta'
        });
    }

    const currencySpendPatterns =
        /\b(?:charg(?:e|ed|es)|pay(?:s|ing)?|paid|costs?|spend(?:s|ing)?|spent|deduct(?:s|ed)?|hand(?:s|ed)?\s+over)\b[^.]{0,80}\b\d+\s*(?:gp|gold|sp|silver|cp)\b|\b\d+\s*(?:gp|gold|sp|silver|cp)\b[^.]{0,80}\b(?:for|to\s+pay|total)\b/gi;
    if (currencySpendPatterns.test(narrative) && !hasCurrencyDelta) {
        warnings.push({
            code: 'currency_mentioned_no_delta',
            message: 'Narrative may change coin but bookkeeping has no goldAdd, silverAdd, or gold/silver delta'
        });
    }

    for (const ev of diff.events) {
        if (/\bHP\s+\d+\s*\/\s*\d+/i.test(ev.text) && !hasHpDelta) {
            warnings.push({
                code: 'event_hp_without_delta',
                message: `Event log mentions HP but no hp delta: ${ev.text.slice(0, 80)}`
            });
            break;
        }
    }

    const playerTurns = ctx.playerTurns ?? '';
    const movementText = [playerTurns, narrative].filter(Boolean).join('\n');
    if (hasMovementLanguage(movementText) && diff.mapUpdate?.discover?.length) {
        const travelDir = inferTravelDirection(movementText, playerTurns);
        const movementDetected = hasMovementLanguage(movementText);
        if (travelDir) {
            for (const d of diff.mapUpdate.discover) {
                if (!d.connectFrom) continue;
                const resolved = resolveDiscoverConnectDirection({
                    label: d.label,
                    connectDirection: d.connectDirection,
                    travelDirection: travelDir,
                    hasMovement: movementDetected
                });
                if (resolved && resolved !== travelDir) {
                    warnings.push({
                        code: 'map_direction_mismatch',
                        message: `mapUpdate discover "${d.label}" connectDirection ${resolved} conflicts with travel direction ${travelDir}`
                    });
                }
            }
        }
    }

    if (
        ctx.scenario &&
        !diffIncludesObjectiveReveal(diff, ctx.scenario) &&
        narrativeLikelyIntroducesHiddenObjective(narrative, ctx.scenario, ctx.objectiveProgress, {
            playerTurns: ctx.playerTurns,
            priorContext: ctx.priorObjectiveContext
        })
    ) {
        warnings.push({
            code: 'objective_introduced_no_reveal',
            message:
                'Narrative appears to introduce a quest objective but bookkeeping has no objectiveReveal'
        });
    }

    return warnings;
}
