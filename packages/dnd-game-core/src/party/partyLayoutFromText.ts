import type { ChatMessage, CharacterSheet, GameRecord, PartyLayout } from '../types';
import type { PartyLayoutIntent, PlayerBeatPlan } from '../turn/playerBeatPlan';
import { movementTargetRoomId } from '../turn/beatPlanValidation';
import { escapeRegExp } from '../util/escapeRegExp';
import { ensureGameParty } from './partyMigration';
import { getGroupForSlot, MAIN_PARTY_GROUP_ID } from './partyLayout';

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

export function layoutFromPartition(
    allSlots: number[],
    groups: number[][]
): PartyLayout {
    const cryptoRef = globalThis.crypto;
    return {
        groups: groups.map((memberSlots, i) => {
            const threadId =
                i === 0 && groups.length === 1
                    ? 'main'
                    : cryptoRef.randomUUID();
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
        .filter(
            (w) =>
                w.length > 2 &&
                combatVerbStem(w) === undefined &&
                !COMBAT_STOP_WORDS.has(w)
        )
        .map(singularizeToken);
}

function sharedCombatTargets(a: string, b: string): string[] {
    const targetsB = new Set(combatTargetTokens(b));
    return combatTargetTokens(a).filter((t) => targetsB.has(t));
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

function hasCombatVerb(core: string): boolean {
    return core.split(' ').some((t) => combatVerbStem(t) !== undefined);
}

/** True when two split action texts describe the same cooperative task (combat paraphrases, elaborations). */
export function splitActionCoresEquivalent(a: string, b: string): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;

    const tokensA = a.split(' ').filter((w) => w.length > 2);
    const tokensB = b.split(' ').filter((w) => w.length > 2);
    const setB = new Set(tokensB);
    const shared = tokensA.filter((t) => setB.has(t));
    const hasCombatA = tokensA.some((t) => combatVerbStem(t) !== undefined);
    const hasCombatB = tokensB.some((t) => combatVerbStem(t) !== undefined);
    if (hasCombatA && hasCombatB) {
        const sharedTargets = shared.filter((t) => combatVerbStem(t) === undefined);
        if (sharedTargets.length >= 1) return true;
    }
    if ((hasCombatA || hasCombatB) && sharedCombatTargets(a, b).length >= 1) {
        return true;
    }
    return false;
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
    if (!cores.every((c) => hasCombatVerb(c))) return false;
    const targetSets = cores.map((c) => new Set(combatTargetTokens(c)));
    const [first, ...rest] = targetSets;
    if (!first || first.size === 0) return false;
    for (const token of first) {
        if (rest.every((set) => set.has(token))) return true;
    }
    return false;
}

const LOCATION_DIVERGENCE_PATTERN =
    /\b(east|west|north|south|northeast|northwest|southeast|southwest|upstairs|downstairs|leave|depart|split off|wait here|stay behind|stay back|hold back|while)\b/;

export function splitPlanHasLocationDivergence(cores: string[]): boolean {
    const directional = cores.map((c) =>
        c.split(' ').filter((w) =>
            ['east', 'west', 'north', 'south', 'northeast', 'northwest', 'southeast', 'southwest'].includes(
                w
            )
        )
    );
    const uniqueDirections = new Set(directional.flat());
    if (uniqueDirections.size >= 2) return true;
    return cores.filter((c) => LOCATION_DIVERGENCE_PATTERN.test(c)).length >= 2;
}

export function splitPlanGroupActionCores(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): string[] {
    const nameSlots = buildNameSlots(sheets);
    return split.groups
        .map((g) => stripCharacterNamesFromAction(g.actionText?.trim() ?? '', nameSlots))
        .filter((t) => t.length > 0);
}

export function splitPlanIsOnePcPerGroup(
    split: NonNullable<PartyLayoutIntent['split']>
): boolean {
    return split.groups.length >= 2 && split.groups.every((g) => g.sheetIds.length === 1);
}

export function userBatchIsSinglePartyCombatAction(
    userBatch: ChatMessage[],
    sheets: Record<string, CharacterSheet>
): boolean {
    const actions = userBatch.filter((m) => m.kind === 'action' && !m.internal);
    if (actions.length !== 1) return false;
    const nameSlots = buildNameSlots(sheets);
    const core = stripCharacterNamesFromAction(actions[0]!.text, nameSlots);
    if (/\bwhile\b/.test(core)) return false;
    return hasCombatVerb(core);
}

/**
 * True when beat-plan split groups describe different tasks/locations, not the same
 * cooperative action copied per PC (e.g. everyone "fight the skeletons").
 */
export function splitPlanHasDistinctGroupTasks(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const nameSlots = buildNameSlots(sheets);
    const cores = split.groups
        .map((g) => stripCharacterNamesFromAction(g.actionText?.trim() ?? '', nameSlots))
        .filter((t) => t.length > 0);
    if (cores.length < 2) return false;
    if (allGroupsShareCombatTarget(cores)) return false;
    return !allSplitActionCoresEquivalent(cores);
}

const DOOR_SKILL_ACTION_PATTERN =
    /\b(pick(\s+the)?\s+lock|unlock|thieves['']?\s*tools|force\s+(open|the)|break\s+(down\s+)?(the\s+)?door|open\s+the\s+\w*\s*door)\b/i;

const PARTY_REGROUP_REQUEST_PATTERN =
    /\b(rejoin|regroup|reunite|rendezvous|catch\s+up\s+with|meet\s+up\s+with)\b/i;

const PASSIVE_WAIT_ACTION_PATTERN =
    /\b(wait|watch|stand\s+by|hold\s+(back|position)|stay\s+(here|behind|put)|guard|remain)\b/i;

/** Single player action to pick a lock, unlock, or open a door — party stays together. */
export function userBatchIsDoorSkillAction(userBatch: ChatMessage[]): boolean {
    const actions = userBatch.filter((m) => m.kind === 'action' && !m.internal);
    if (actions.length !== 1) return false;
    if (/\bwhile\b/i.test(actions[0]!.text)) return false;
    return DOOR_SKILL_ACTION_PATTERN.test(actions[0]!.text);
}

/** Player text asks to reunite with the party (e.g. "rejoin Bar"). */
export function userBatchRequestsPartyRegroup(userBatch: ChatMessage[]): boolean {
    return userBatch
        .filter((m) => m.kind === 'action' && !m.internal)
        .some((m) => PARTY_REGROUP_REQUEST_PATTERN.test(m.text));
}

/** When the party is split, set regroup from player text or movement into another group's room. */
export function enrichBeatPlanPartyRegroup(
    game: GameRecord,
    plan: PlayerBeatPlan,
    userBatch?: ChatMessage[],
    anchorSlot?: number
): PlayerBeatPlan {
    ensureGameParty(game);
    const party = game.dnd.party;
    if (!party || party.groups.length <= 1) return plan;
    if (plan.partyLayout?.regroup) return plan;
    if (plan.partyLayout?.split) return plan;

    let shouldRegroup = false;
    if (userBatch?.length && userBatchRequestsPartyRegroup(userBatch)) {
        shouldRegroup = true;
    } else {
        const targetRoom = movementTargetRoomId(plan);
        const map = game.dnd.explorationMap;
        const slot = anchorSlot ?? party.groups[0]!.memberSlots[0];
        if (targetRoom && map && slot != null) {
            const anchorGroup = getGroupForSlot(party, slot);
            for (const group of party.groups) {
                if (anchorGroup && group.id === anchorGroup.id) continue;
                const otherRoom = map.positions[String(group.memberSlots[0]!)]?.trim();
                if (otherRoom && otherRoom === targetRoom) {
                    shouldRegroup = true;
                    break;
                }
            }
        }
    }

    if (!shouldRegroup) return plan;
    return {
        ...plan,
        partyLayout: { regroup: true }
    };
}

export function splitPlanIsSoloDoorTaskWithOthersWaiting(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const cores = splitPlanGroupActionCores(split, sheets);
    if (cores.length < 2) return false;
    const hasDoorTask = cores.some(
        (c) =>
            DOOR_SKILL_ACTION_PATTERN.test(c) ||
            /\b(lock|door|thieves|unlock)\b/.test(c)
    );
    const hasPassive = cores.some((c) => PASSIVE_WAIT_ACTION_PATTERN.test(c));
    return hasDoorTask && hasPassive;
}

export function partitionDiffersFromGroup(
    currentMemberSlots: number[],
    groups: number[][]
): boolean {
    if (groups.length < 2) return false;
    const sortedCurrent = [...currentMemberSlots].sort((a, b) => a - b);
    const flat = groups.flat().sort((a, b) => a - b);
    if (flat.length !== sortedCurrent.length) return true;
    if (flat.some((s, i) => s !== sortedCurrent[i])) return true;
    if (groups.length === 1 && groups[0]!.length === sortedCurrent.length) return false;
    return groups.length >= 2;
}
