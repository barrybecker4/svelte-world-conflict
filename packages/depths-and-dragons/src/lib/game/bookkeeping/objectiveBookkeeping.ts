import type { BookkeepingDiff } from './bookkeeping';
import type { CustomObjectiveInput } from '../scenario/objectiveProgress';
import type { Scenario, ScenarioObjective, ScenarioObjectiveProgress } from '../types';
import {
    allScenarioObjectiveIds,
    isObjectiveRevealed,
    isValidObjectiveId,
    normalizeObjectiveProgress,
    slugifyObjectiveText,
    uniqueCustomObjectiveId
} from '../scenario/objectiveProgress';

const STOP_WORDS = new Set([
    'about',
    'after',
    'before',
    'clearly',
    'could',
    'defeat',
    'discover',
    'explore',
    'find',
    'free',
    'from',
    'into',
    'must',
    'need',
    'party',
    'recover',
    'rescue',
    'return',
    'should',
    'stolen',
    'that',
    'their',
    'them',
    'they',
    'this',
    'through',
    'when',
    'with',
    'within'
]);

const OOC_OBJECTIVE_REQUEST =
    /\b(?:add|reveal|show|track|include|update|put)\b[^.\n]{0,120}\bobjectives?\b/i;

const CHAT_LINE_PREFIX = /^\[[^\]]+\]\s*/;

const GARBAGE_CUSTOM_OBJECTIVE =
    /^\[[^\]]+\]\s|\/\s*ooc\]/i;

function significantTerms(text: string): string[] {
    return text
        .toLowerCase()
        .split(/\W+/)
        .filter((word) => word.length >= 4 && !STOP_WORDS.has(word));
}

function saplingQuestBoost(text: string, objective: ScenarioObjective): number {
    if (!objective.id.includes('sapling') || !/\bsapling\b/i.test(text)) return 0;
    let boost = 8;
    if (/\b(?:recover|retrieve|return|stolen|restore|balance)\b/i.test(text)) boost += 2;
    return boost;
}

function objectiveMatchScore(text: string, objective: ScenarioObjective): number {
    const lower = text.toLowerCase();
    const titleLower = objective.title.toLowerCase();
    if (lower.includes(titleLower)) return 100;

    const titleTerms = significantTerms(objective.title);
    const descTerms = significantTerms(objective.description);

    let titleScore = 0;
    for (const term of titleTerms) {
        if (lower.includes(term)) titleScore += term.length >= 6 ? 3 : 2;
    }

    let descScore = 0;
    for (const term of descTerms) {
        if (titleTerms.includes(term)) continue;
        if (lower.includes(term)) descScore += 1;
    }

    let score = 0;
    if (titleScore === 0) {
        score = descScore >= 5 ? descScore : 0;
    } else {
        score = titleScore + descScore;
    }
    return Math.max(score, saplingQuestBoost(lower, objective));
}

function stripChatPrefixes(text: string): string {
    return text
        .split('\n')
        .map((line) => line.replace(CHAT_LINE_PREFIX, '').trim())
        .filter(Boolean)
        .join('\n');
}

function explicitHiddenObjectiveIdInText(
    text: string,
    scenario: Scenario,
    progress: ScenarioObjectiveProgress
): string | undefined {
    for (const id of allScenarioObjectiveIds(scenario)) {
        if (isObjectiveRevealed(progress, id)) continue;
        if (text.includes(id)) return id;
    }
    return undefined;
}

function isGarbageCustomObjectiveTitle(title: string): boolean {
    return GARBAGE_CUSTOM_OBJECTIVE.test(title.trim());
}

function filterGarbageCustomObjectives(
    entries: CustomObjectiveInput[]
): CustomObjectiveInput[] {
    return entries.filter((entry) => !isGarbageCustomObjectiveTitle(entry.title));
}

function extractOocObjectiveSearchPhrases(playerTurns: string): string[] {
    const stripped = stripChatPrefixes(playerTurns);
    const phrases: string[] = [...extractQuotedObjectivePhrases(stripped)];

    const saplingObjective = stripped.match(/\b(?:the\s+)?sapling\s+objective\b/i);
    if (saplingObjective && !phrases.includes(saplingObjective[0])) {
        phrases.push(saplingObjective[0]);
    }

    const saplingQuest = stripped.match(
        /\b(?:recover|retrieve|return)\s+(?:the\s+)?(?:stolen\s+)?sapling\b/i
    );
    if (saplingQuest && !phrases.includes(saplingQuest[0])) {
        phrases.push(saplingQuest[0]);
    }

    if (phrases.length > 0) return phrases;
    return [stripped];
}

export function narrativeIntroducesObjective(
    narrative: string,
    objective: ScenarioObjective
): boolean {
    return objectiveMatchScore(narrative, objective) >= 4;
}

function hiddenScenarioObjectives(
    scenario: Scenario,
    progress: ScenarioObjectiveProgress
): ScenarioObjective[] {
    const hidden: ScenarioObjective[] = [];
    if (!isObjectiveRevealed(progress, scenario.primaryObjective.id)) {
        hidden.push(scenario.primaryObjective);
    }
    for (const subquest of scenario.subquestObjectives) {
        if (!isObjectiveRevealed(progress, subquest.id)) hidden.push(subquest);
    }
    return hidden;
}

function bestMatchingHiddenObjective(
    text: string,
    scenario: Scenario,
    progress: ScenarioObjectiveProgress
): ScenarioObjective | undefined {
    const candidates = hiddenScenarioObjectives(scenario, progress)
        .map((objective) => ({ objective, score: objectiveMatchScore(text, objective) }))
        .filter((entry) => entry.score >= 4)
        .sort((a, b) => b.score - a.score);
    return candidates[0]?.objective;
}

export function inferObjectiveRevealFromNarrative(
    narrative: string,
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined
): string | undefined {
    if (!scenario) return undefined;

    const prog = normalizeObjectiveProgress(progress, scenario);
    const explicit = explicitHiddenObjectiveIdInText(narrative, scenario, prog);
    if (explicit) return explicit;

    const candidates: Array<{ id: string; score: number }> = [];

    if (
        !isObjectiveRevealed(prog, scenario.primaryObjective.id) &&
        narrativeIntroducesObjective(narrative, scenario.primaryObjective)
    ) {
        candidates.push({
            id: scenario.primaryObjective.id,
            score: objectiveMatchScore(narrative, scenario.primaryObjective) + 10
        });
    }

    for (const subquest of scenario.subquestObjectives) {
        if (isObjectiveRevealed(prog, subquest.id)) continue;
        if (!narrativeIntroducesObjective(narrative, subquest)) continue;
        candidates.push({
            id: subquest.id,
            score: objectiveMatchScore(narrative, subquest)
        });
    }

    if (candidates.length === 0) return undefined;
    candidates.sort((a, b) => b.score - a.score);
    return candidates[0]?.id;
}

export function isOocObjectiveRequest(playerTurns: string): boolean {
    return OOC_OBJECTIVE_REQUEST.test(playerTurns);
}

function extractQuotedObjectivePhrases(text: string): string[] {
    const phrases: string[] = [];
    for (const match of text.matchAll(/"([^"]+)"/g)) {
        const phrase = match[1]?.trim();
        if (phrase) phrases.push(phrase);
    }
    for (const match of text.matchAll(/'([^']+)'/g)) {
        const phrase = match[1]?.trim();
        if (phrase && !phrases.includes(phrase)) phrases.push(phrase);
    }
    if (phrases.length > 0) return phrases;

    const likeMatch = text.match(/\bobjectives?\s+like\s+(.+)/i);
    if (!likeMatch?.[1]) return phrases;

    return likeMatch[1]
        .split(/\s+(?:and|,)\s+/i)
        .map((part) => part.replace(/^["']|["']$/g, '').trim())
        .filter(Boolean);
}

function titleFromObjectivePhrase(phrase: string): string {
    const trimmed = phrase.trim();
    if (trimmed.length <= 72) return trimmed;
    return `${trimmed.slice(0, 69).trim()}...`;
}

export function inferObjectiveUpdatesFromOocAsk(
    playerTurns: string,
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined
): { objectiveRevealIds: string[]; customObjectivesAdd: CustomObjectiveInput[] } {
    if (!scenario || !isOocObjectiveRequest(playerTurns)) {
        return { objectiveRevealIds: [], customObjectivesAdd: [] };
    }

    const prog = normalizeObjectiveProgress(progress, scenario);
    const strippedTurns = stripChatPrefixes(playerTurns);
    const explicit = explicitHiddenObjectiveIdInText(strippedTurns, scenario, prog);
    if (explicit) {
        return { objectiveRevealIds: [explicit], customObjectivesAdd: [] };
    }

    const searchTexts = extractOocObjectiveSearchPhrases(playerTurns);

    const objectiveRevealIds: string[] = [];
    const customObjectivesAdd: CustomObjectiveInput[] = [];

    for (const text of searchTexts) {
        const matched = bestMatchingHiddenObjective(text, scenario, prog);
        if (matched && !objectiveRevealIds.includes(matched.id)) {
            objectiveRevealIds.push(matched.id);
            continue;
        }

        const title = titleFromObjectivePhrase(stripChatPrefixes(text));
        if (!title || title.length < 8 || isGarbageCustomObjectiveTitle(title)) continue;
        const baseId = slugifyObjectiveText(title);
        const id = uniqueCustomObjectiveId(baseId, prog, scenario);
        if (
            customObjectivesAdd.some((entry) => entry.title.toLowerCase() === title.toLowerCase()) ||
            (prog.customObjectives ?? []).some(
                (entry) => entry.title.toLowerCase() === title.toLowerCase()
            )
        ) {
            continue;
        }
        customObjectivesAdd.push({ id, title, description: title });
    }

    if (objectiveRevealIds.length === 0 && customObjectivesAdd.length === 0) {
        const fallback = bestMatchingHiddenObjective(strippedTurns, scenario, prog);
        if (fallback) objectiveRevealIds.push(fallback.id);
    }

    return { objectiveRevealIds, customObjectivesAdd };
}

export interface ObjectiveRepairOptions {
    playerTurns?: string;
    oocOnlyBeat?: boolean;
}

function validObjectiveRevealIds(
    ids: string[],
    scenario: Scenario | undefined
): string[] {
    if (!scenario) return [];
    return ids.filter((id) => isValidObjectiveId(scenario, id));
}

export function diffIncludesObjectiveReveal(
    diff: BookkeepingDiff,
    scenario: Scenario
): boolean {
    const update = diff.objectiveUpdate;
    if (!update) return false;
    if (update.objectiveReveal && isValidObjectiveId(scenario, update.objectiveReveal)) {
        return true;
    }
    if (validObjectiveRevealIds(update.objectiveRevealIds ?? [], scenario).length > 0) {
        return true;
    }
    return filterGarbageCustomObjectives(update.customObjectivesAdd ?? []).length > 0;
}

export function repairMissingObjectiveReveal(
    diff: BookkeepingDiff,
    narrative: string,
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined,
    options?: ObjectiveRepairOptions
): BookkeepingDiff {
    const reveal = diff.objectiveUpdate?.objectiveReveal;
    const revealIds = diff.objectiveUpdate?.objectiveRevealIds ?? [];

    let objectiveReveal =
        reveal && scenario && isValidObjectiveId(scenario, reveal) ? reveal : undefined;
    let objectiveRevealIds = validObjectiveRevealIds(revealIds, scenario);
    let customObjectivesAdd = filterGarbageCustomObjectives(
        diff.objectiveUpdate?.customObjectivesAdd ?? []
    );

    if (options?.oocOnlyBeat && options.playerTurns?.trim()) {
        const oocUpdates = inferObjectiveUpdatesFromOocAsk(
            options.playerTurns,
            scenario,
            progress
        );
        const oocRevealIds = validObjectiveRevealIds(oocUpdates.objectiveRevealIds, scenario);
        if (oocRevealIds.length > 0) {
            objectiveRevealIds = [...new Set([...objectiveRevealIds, ...oocRevealIds])];
            if (!objectiveReveal && objectiveRevealIds.length === 1) {
                objectiveReveal = objectiveRevealIds[0];
            }
            customObjectivesAdd = filterGarbageCustomObjectives(customObjectivesAdd);
        }
        const oocCustoms = filterGarbageCustomObjectives(oocUpdates.customObjectivesAdd);
        if (oocRevealIds.length === 0 && oocCustoms.length > 0) {
            customObjectivesAdd = [...customObjectivesAdd, ...oocCustoms];
        }
    }

    if (
        !objectiveReveal &&
        objectiveRevealIds.length === 0 &&
        customObjectivesAdd.length === 0
    ) {
        const inferred = inferObjectiveRevealFromNarrative(narrative, scenario, progress);
        if (inferred) objectiveReveal = inferred;
    } else if (reveal && !objectiveReveal) {
        const inferred = inferObjectiveRevealFromNarrative(narrative, scenario, progress);
        if (inferred) objectiveReveal = inferred;
    }

    if (
        !objectiveReveal &&
        objectiveRevealIds.length === 0 &&
        customObjectivesAdd.length === 0
    ) {
        return diff;
    }

    return {
        ...diff,
        objectiveUpdate: {
            ...diff.objectiveUpdate,
            objectiveReveal,
            objectiveRevealIds: objectiveRevealIds.length > 0 ? objectiveRevealIds : undefined,
            customObjectivesAdd:
                customObjectivesAdd.length > 0 ? customObjectivesAdd : undefined
        }
    };
}

export function narrativeLikelyIntroducesHiddenObjective(
    narrative: string,
    scenario: Scenario | undefined,
    progress: ScenarioObjectiveProgress | undefined
): boolean {
    return inferObjectiveRevealFromNarrative(narrative, scenario, progress) !== undefined;
}
