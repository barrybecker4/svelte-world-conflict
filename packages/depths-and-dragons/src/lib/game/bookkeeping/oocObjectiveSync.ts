import type { BookkeepingDiff } from './bookkeeping';
import {
    allScenarioObjectiveIds,
    isObjectiveRevealed,
    normalizeObjectiveProgress
} from '../scenario/objectiveProgress';
import { getScenarioById } from '../scenario/scenarios';
import type { GameRecord, Scenario, ScenarioObjective } from '../types';

const OBJECTIVE_ASK_PATTERN =
    /\b(objectives?|quests?|goals?|track(?:er|ing)?|reveal|show objectives?|add it|yes,? add)\b/i;

const TRACKER_CONFIRM_PATTERN =
    /\b(added to the tracker|has been added|now (?:on|in) the tracker|objective.*added)\b/i;

function normalizeSearchText(text: string): string {
    return text.toLowerCase().replace(/[^a-z0-9\s'-]/g, ' ');
}

function distinctiveIdPartMatches(text: string, id: string, allIds: string[]): boolean {
    const parts = id.split('-').filter((part) => part.length > 3);
    return parts.some(
        (part) =>
            text.includes(part) &&
            allIds.every((otherId) => otherId === id || !otherId.includes(part))
    );
}

function idPartsMatch(text: string, id: string, allIds: string[]): boolean {
    const parts = id.split('-').filter((part) => part.length > 2);
    if (parts.length === 0) return false;
    if (parts.length >= 2 && parts.every((part) => text.includes(part))) return true;
    return distinctiveIdPartMatches(text, id, allIds);
}

function titleMatches(text: string, title: string): boolean {
    const tokens = title
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((word) => word.length > 3 && !['find', 'the', 'map'].includes(word));
    return tokens.length > 0 && tokens.every((word) => text.includes(word));
}

export function scenarioObjectiveMentioned(
    text: string,
    objective: ScenarioObjective,
    allIds: string[] = []
): boolean {
    const normalized = normalizeSearchText(text);
    if (idPartsMatch(normalized, objective.id, allIds.length > 0 ? allIds : [objective.id])) {
        return true;
    }
    return titleMatches(normalized, objective.title);
}

export function findMentionedScenarioObjectiveIds(
    scenario: Scenario,
    text: string
): string[] {
    const allIds = [scenario.primaryObjective.id, ...scenario.subquestObjectives.map((o) => o.id)];
    const objectives = [scenario.primaryObjective, ...scenario.subquestObjectives];
    return objectives
        .filter((objective) => scenarioObjectiveMentioned(text, objective, allIds))
        .map((objective) => objective.id);
}

export function playerTurnsAskAboutObjectives(playerTurns: string): boolean {
    return OBJECTIVE_ASK_PATTERN.test(playerTurns);
}

export function narrativeConfirmsObjectiveTrackerUpdate(narrative: string): boolean {
    return TRACKER_CONFIRM_PATTERN.test(narrative);
}

function existingRevealIds(diff: BookkeepingDiff): string[] {
    const update = diff.objectiveUpdate;
    if (!update) return [];
    return [
        ...(update.objectiveReveal ? [update.objectiveReveal] : []),
        ...(update.objectiveRevealIds ?? [])
    ];
}

function hasObjectiveRevealInDiff(diff: BookkeepingDiff): boolean {
    const update = diff.objectiveUpdate;
    if (!update) return false;
    return (
        Boolean(update.objectiveReveal) ||
        (update.objectiveRevealIds?.length ?? 0) > 0 ||
        (update.customObjectivesAdd?.length ?? 0) > 0
    );
}

/** Match scenario catalog ids from OOC player turns + narrative when bookkeeping omitted objectiveUpdate. */
export function mergeOocObjectiveUpdateIntoDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    narrative: string,
    playerTurns: string,
    oocOnlyBeat?: boolean
): { diff: BookkeepingDiff; mergedIds: string[] } {
    if (!oocOnlyBeat) return { diff, mergedIds: [] };

    const scenario = getScenarioById(game.dnd.scenarioId);
    if (!scenario) return { diff, mergedIds: [] };

    const asksObjectives = playerTurnsAskAboutObjectives(playerTurns);
    const confirmsTracker = narrativeConfirmsObjectiveTrackerUpdate(narrative);
    if (!asksObjectives && !confirmsTracker) return { diff, mergedIds: [] };

    const searchText = `${playerTurns}\n${narrative}`;
    const mentioned = findMentionedScenarioObjectiveIds(scenario, searchText);
    if (mentioned.length === 0 && hasObjectiveRevealInDiff(diff)) {
        return { diff, mergedIds: [] };
    }

    const progress = normalizeObjectiveProgress(game.dnd.objectiveProgress, scenario);
    const alreadyRevealed = new Set([
        ...progress.revealedObjectiveIds,
        ...existingRevealIds(diff)
    ]);
    const toReveal = mentioned.filter((id) => !alreadyRevealed.has(id));
    if (toReveal.length === 0) return { diff, mergedIds: [] };

    const update = diff.objectiveUpdate ?? {};
    const revealIds = [...(update.objectiveRevealIds ?? [])];
    if (update.objectiveReveal && !revealIds.includes(update.objectiveReveal)) {
        revealIds.push(update.objectiveReveal);
    }
    for (const id of toReveal) {
        if (!revealIds.includes(id)) revealIds.push(id);
    }

    return {
        diff: {
            ...diff,
            objectiveUpdate: {
                ...update,
                objectiveReveal: update.objectiveReveal ?? revealIds[0],
                objectiveRevealIds: revealIds
            }
        },
        mergedIds: toReveal
    };
}

export function convertCustomObjectivesToScenarioReveals(
    diff: BookkeepingDiff,
    scenario: Scenario | undefined
): BookkeepingDiff {
    const update = diff.objectiveUpdate;
    if (!update?.customObjectivesAdd?.length || !scenario) return diff;

    const revealIds = new Set([
        ...(update.objectiveRevealIds ?? []),
        ...(update.objectiveReveal ? [update.objectiveReveal] : [])
    ]);
    const remainingCustom = [];

    for (const entry of update.customObjectivesAdd) {
        const text = `${entry.title} ${entry.description}`;
        const matched = findMentionedScenarioObjectiveIds(scenario, text);
        if (matched.length === 1 && allScenarioObjectiveIds(scenario).includes(matched[0]!)) {
            revealIds.add(matched[0]!);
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

export function oocObjectiveUpdateMissing(
    diff: BookkeepingDiff,
    playerTurns: string,
    narrative: string,
    oocOnlyBeat?: boolean
): boolean {
    if (!oocOnlyBeat) return false;
    if (hasObjectiveRevealInDiff(diff)) return false;
    return playerTurnsAskAboutObjectives(playerTurns) || narrativeConfirmsObjectiveTrackerUpdate(narrative);
}

export function unrevealedScenarioObjectives(
    game: GameRecord,
    scenario: Scenario | undefined
): string[] {
    if (!scenario) return [];
    const progress = normalizeObjectiveProgress(game.dnd.objectiveProgress, scenario);
    return allScenarioObjectiveIds(scenario).filter(
        (id) => !isObjectiveRevealed(progress, id)
    );
}
