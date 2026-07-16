import type { CharacterSheet, PartyLayout } from '../types';
import type { PartyLayoutIntent } from '../turn/plan/playerBeatPlan';
import { escapeRegExp } from '../util/escapeRegExp';
import { MAIN_PARTY_GROUP_ID } from './partyLayout';

export interface NameSlot {
    slot: number;
    name: string;
    pattern: RegExp;
}

export function buildNameSlots(sheets: Record<string, CharacterSheet>): NameSlot[] {
    const out: NameSlot[] = [];
    for (const [key, sheet] of Object.entries(sheets)) {
        const slot = parseInt(key, 10);
        if (Number.isNaN(slot) || !sheet.name.trim()) continue;
        const name = sheet.name.trim();
        out.push({
            slot,
            name,
            pattern: new RegExp(`\\b${escapeRegExp(name)}\\b`, 'i')
        });
    }
    return out.sort((a, b) => b.name.length - a.name.length);
}

export function layoutFromPartition(allSlots: number[], groups: number[][]): PartyLayout {
    const cryptoRef = globalThis.crypto;
    return {
        groups: groups.map((memberSlots, i) => {
            const threadId = i === 0 && groups.length === 1 ? 'main' : cryptoRef.randomUUID();
            return {
                id: i === 0 && groups.length === 1 ? MAIN_PARTY_GROUP_ID : cryptoRef.randomUUID(),
                memberSlots: [...memberSlots].sort((a, b) => a - b),
                threadId,
                visibleThreadIds: [threadId]
            };
        })
    };
}

function normalizeSplitActionText(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripCharacterNamesFromAction(text: string, nameSlots: NameSlot[]): string {
    let stripped = text;
    for (const ns of nameSlots) {
        stripped = stripped.replace(ns.pattern, ' ');
    }
    return normalizeSplitActionText(stripped);
}

const COMBAT_ACTION_VERBS = new Set([
    'fight',
    'attack',
    'charge',
    'kill',
    'defeat',
    'battle',
    'strike',
    'engage',
    'slay',
    'stab',
    'slash',
    'thrust',
    'pierce',
    'hack',
    'cut',
    'shoot',
    'fire',
    'punch',
    'kick',
    'swing',
    'hit'
]);

const COMBAT_STOP_WORDS = new Set([
    'the',
    'and',
    'with',
    'for',
    'into',
    'from',
    'that',
    'this',
    'until',
    'they',
    'them',
    'their',
    'are',
    'was',
    'were',
    'all',
    'any',
    'each',
    'every',
    'other',
    'remaining'
]);

function singularizeToken(token: string): string {
    if (token.length > 3 && token.endsWith('s') && !token.endsWith('ss')) {
        return token.slice(0, -1);
    }
    return token;
}

function combatTargetTokens(core: string): string[] {
    return core
        .split(' ')
        .filter(w => w.length > 2 && combatVerbStem(w) === undefined && !COMBAT_STOP_WORDS.has(w))
        .map(singularizeToken);
}

function sharedCombatTargets(a: string, b: string): string[] {
    const targetsB = new Set(combatTargetTokens(b));
    return combatTargetTokens(a).filter(t => targetsB.has(t));
}

function combatVerbStem(token: string): string | undefined {
    if (COMBAT_ACTION_VERBS.has(token)) return token;
    if (token.endsWith('s') && COMBAT_ACTION_VERBS.has(token.slice(0, -1))) {
        return token.slice(0, -1);
    }
    if (token.endsWith('ing') && COMBAT_ACTION_VERBS.has(token.slice(0, -3))) {
        return token.slice(0, -3);
    }
    if (token.endsWith('ed') && COMBAT_ACTION_VERBS.has(token.slice(0, -2))) {
        return token.slice(0, -2);
    }
    return undefined;
}

const COMBAT_PRONOUN_TARGETS = new Set(['them', 'those', 'it', 'him', 'her']);

export function hasCombatVerb(core: string): boolean {
    return core.split(' ').some(t => combatVerbStem(t) !== undefined);
}

function coreUsesCombatPronounTarget(core: string): boolean {
    return core.split(' ').some(t => COMBAT_PRONOUN_TARGETS.has(t));
}

function coresShareCombatEncounterViaPronoun(cores: string[]): boolean {
    if (cores.length < 2 || !cores.every(c => hasCombatVerb(c))) return false;
    const withPronoun = cores.filter(coreUsesCombatPronounTarget);
    const withExplicit = cores.filter(c => combatTargetTokens(c).length > 0);
    return withPronoun.length > 0 && withExplicit.length > 0;
}

/** True when two split action texts describe the same cooperative task (combat paraphrases, elaborations). */
export function splitActionCoresEquivalent(a: string, b: string): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;

    const tokensA = a.split(' ').filter(w => w.length > 2);
    const tokensB = b.split(' ').filter(w => w.length > 2);
    const setB = new Set(tokensB);
    const shared = tokensA.filter(t => setB.has(t));
    const hasCombatA = tokensA.some(t => combatVerbStem(t) !== undefined);
    const hasCombatB = tokensB.some(t => combatVerbStem(t) !== undefined);
    if (hasCombatA && hasCombatB) {
        if (
            (coreUsesCombatPronounTarget(a) && combatTargetTokens(b).length > 0) ||
            (coreUsesCombatPronounTarget(b) && combatTargetTokens(a).length > 0)
        ) {
            return true;
        }
        const sharedTargets = shared.filter(t => combatVerbStem(t) === undefined);
        if (sharedTargets.length >= 1) return true;
    }
    return (hasCombatA || hasCombatB) && sharedCombatTargets(a, b).length >= 1;
}

function allSplitActionCoresEquivalent(cores: string[]): boolean {
    for (let i = 0; i < cores.length; i++) {
        for (let j = i + 1; j < cores.length; j++) {
            if (!splitActionCoresEquivalent(cores[i]!, cores[j]!)) return false;
        }
    }
    return true;
}

function allGroupsShareCombatTarget(cores: string[]): boolean {
    if (cores.length < 2) return false;
    if (!cores.every(c => hasCombatVerb(c))) return false;
    const targetSets = cores.map(c => new Set(combatTargetTokens(c)));
    const [first, ...rest] = targetSets;
    if (!first || first.size === 0) return false;
    for (const token of first) {
        if (rest.every(set => set.has(token))) return true;
    }
    return false;
}

export function splitPlanGroupActionCores(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): string[] {
    const nameSlots = buildNameSlots(sheets);
    return split.groups
        .map(g => stripCharacterNamesFromAction(g.actionText?.trim() ?? '', nameSlots))
        .filter(t => t.length > 0);
}

/**
 * True when beat-plan split groups describe different tasks/locations, not the same
 * cooperative action copied per PC (e.g. everyone "fight the skeletons").
 */
export function splitPlanHasDistinctGroupTasks(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const cores = splitPlanGroupActionCores(split, sheets);
    if (cores.length < 2) return false;
    if (allGroupsShareCombatTarget(cores)) return false;
    if (coresShareCombatEncounterViaPronoun(cores)) return false;
    return !allSplitActionCoresEquivalent(cores);
}

/**
 * True when beat-plan split assigns one PC per group, every group attacks, and no one
 * moves to a different location (simultaneous cooperative combat in one encounter).
 */
export function splitPlanIsPerPcCooperativeCombat(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const cores = splitPlanGroupActionCores(split, sheets);
    if (cores.length < 2) return false;
    if (split.groups.some(g => g.sheetIds.length !== 1)) return false;
    if (!cores.every(c => hasCombatVerb(c))) return false;
    return !splitPlanHasGeographicDivergence(split, sheets);
}

const PASSIVE_SPLIT_ACTION_PREFIXES = [
    'wait',
    'stand by',
    'keep watch',
    'watch',
    'stay put',
    'stay',
    'remain',
    'hold position',
    'hold back',
    'guard',
    'look on',
    'observe'
];

/** Single-word stems whose conjugations count as passive (remains, stays, waiting…). */
const PASSIVE_VERB_STEMS = new Set(['wait', 'watch', 'stay', 'remain', 'guard', 'observe']);

function passiveActionStem(token: string): string {
    if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3);
    if (token.length > 4 && token.endsWith('ed')) return token.slice(0, -2);
    return singularizeToken(token);
}

/** True when beat-plan split group actionText is a passive "allies wait nearby" task. */
export function isPassiveSplitGroupAction(normalizedCore: string): boolean {
    if (!normalizedCore) return false;
    if (
        PASSIVE_SPLIT_ACTION_PREFIXES.some(
            prefix => normalizedCore === prefix || normalizedCore.startsWith(`${prefix} `)
        )
    ) {
        return true;
    }
    const first = normalizedCore.split(' ')[0];
    if (!first) return false;
    return PASSIVE_VERB_STEMS.has(passiveActionStem(first));
}

/**
 * True when beat-plan split is one active PC and allies only wait nearby (lock pick, shopping, NPC talk).
 * The party stays colocated — do not split threads.
 * Directed travel while allies wait ("leave the others behind") is a real geographic split, not this case.
 */
export function splitPlanIsSoloTaskWithWaitingAllies(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const nameSlots = buildNameSlots(sheets);
    const groupsWithCores = split.groups
        .map(g => ({
            core: stripCharacterNamesFromAction(g.actionText?.trim() ?? '', nameSlots)
        }))
        .filter(g => g.core.length > 0);
    if (groupsWithCores.length !== 2) return false;
    const passive = groupsWithCores.filter(g => isPassiveSplitGroupAction(g.core));
    const active = groupsWithCores.filter(g => !isPassiveSplitGroupAction(g.core));
    if (passive.length !== 1 || active.length !== 1) return false;
    // Geographic departure while allies wait is a valid party split.
    if (actionCoreHasGeographicDeparture(active[0]!.core)) return false;
    return true;
}

const GEO_DIRECTION_PATTERN = /\b(?:north|south|east|west|northeast|northwest|southeast|southwest|up|down|stairs)\b/;
const GEO_MOVE_PATTERN =
    /\b(?:go|goes|head|heads|walk|walks|travel|travels|enter|enters|leave|leaves|run|runs|move|moves|step|steps|stepped|slip|slips|slipped)\w*\b/;
/** Through a door/passage — compass optional (e.g. "go through the door"). Beat-plan actionText only. */
const GEO_PASSAGE_PATTERN =
    /\b(?:through|thru)\b[\w\s]{0,24}\b(?:door|doorway|passage|portal|gate|threshold|opening)\b|\b(?:door|doorway|passage|portal|gate)\b[\w\s]{0,24}\b(?:through|thru)\b/;
/** Enter another space without compass (e.g. "enter the corridor"). Beat-plan actionText only. */
const GEO_ENTER_PATTERN =
    /\b(?:enter|enters|entered)\b[\w\s]{0,32}\b(?:room|corridor|hall|hallway|chamber|passage|tunnel|alcove|stair)\w*\b/;

/** True when beat-plan actionText describes directed travel away from the current room. */
export function actionCoreHasGeographicDeparture(core: string): boolean {
    if (GEO_DIRECTION_PATTERN.test(core) && GEO_MOVE_PATTERN.test(core)) return true;
    if (GEO_PASSAGE_PATTERN.test(core) && GEO_MOVE_PATTERN.test(core)) return true;
    if (GEO_ENTER_PATTERN.test(core)) return true;
    return false;
}

/** True when split groups describe movement to different locations (e.g. east vs west). */
export function splitPlanHasGeographicDivergence(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const cores = splitPlanGroupActionCores(split, sheets);
    if (cores.length < 2) return false;
    const directed = cores.filter(c => actionCoreHasGeographicDeparture(c));
    if (directed.length >= 2) {
        const directions = directed
            .map(c => c.match(GEO_DIRECTION_PATTERN)?.[0])
            .filter((d): d is string => Boolean(d));
        return new Set(directions).size >= 2;
    }
    // One-sided departure: one group travels away while allies stay/remain behind.
    if (directed.length === 1 && cores.length === 2) {
        const other = cores.find(c => !actionCoreHasGeographicDeparture(c));
        return Boolean(other && isPassiveSplitGroupAction(other));
    }
    return false;
}

export function partitionDiffersFromGroup(currentMemberSlots: number[], groups: number[][]): boolean {
    if (groups.length < 2) return false;
    const sortedCurrent = [...currentMemberSlots].sort((a, b) => a - b);
    const flat = groups.flat().sort((a, b) => a - b);
    if (flat.length !== sortedCurrent.length) return true;
    if (flat.some((s, i) => s !== sortedCurrent[i])) return true;
    if (groups.length === 1 && groups[0]!.length === sortedCurrent.length) return false;
    return groups.length >= 2;
}
