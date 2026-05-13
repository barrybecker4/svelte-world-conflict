import type { ProposalKind } from '$lib/game/types';
import type { RuleNode, ThenEffect, WhenTrigger, WhoSubject } from '$lib/game/dsl/types';

function isRecord(x: unknown): x is Record<string, unknown> {
    return typeof x === 'object' && x !== null;
}

function parseWhen(x: unknown): WhenTrigger | null {
    if (!isRecord(x) || typeof x.type !== 'string') return null;
    switch (x.type) {
        case 'proposalPassed':
        case 'proposalFailed':
            return { type: x.type };
        case 'turnOf':
            return {
                type: 'turnOf',
                kind: x.kind === 'any' ? 'any' : 'player',
                playerSlotIndex: typeof x.playerSlotIndex === 'number' ? x.playerSlotIndex : undefined
            };
        case 'playerReachedPoints':
            if (typeof x.n !== 'number') return null;
            return {
                type: 'playerReachedPoints',
                n: x.n,
                comparison: x.comparison === '<=' ? '<=' : '>='
            };
        case 'pointsDelta':
            return {
                type: 'pointsDelta',
                direction: x.direction === 'lose' ? 'lose' : 'earn',
                minAbsN: typeof x.minAbsN === 'number' ? x.minAbsN : undefined
            };
        case 'diceRolled':
            return { type: 'diceRolled', faces: typeof x.faces === 'number' ? x.faces : undefined };
        default:
            return null;
    }
}

function parseWho(x: unknown): WhoSubject | null {
    if (!isRecord(x) || typeof x.type !== 'string') return null;
    switch (x.type) {
        case 'proposer':
        case 'votersFor':
        case 'votersAgainst':
        case 'currentPlayer':
        case 'pointsLeader':
        case 'pointsTrailer':
            return { type: x.type };
        case 'allExceptSubject': {
            const inner = parseWho(x.inner);
            return inner ? { type: 'allExceptSubject', inner } : null;
        }
        case 'abovePoints':
        case 'belowPoints':
            return typeof x.n === 'number' ? { type: x.type, n: x.n } : null;
        default:
            return null;
    }
}

function parseThenEffect(x: unknown): ThenEffect | null {
    if (!isRecord(x) || typeof x.type !== 'string') return null;
    switch (x.type) {
        case 'adjustPoints':
            return typeof x.delta === 'number' ? { type: 'adjustPoints', delta: x.delta } : null;
        case 'setPointsLockUntil':
            if (!isRecord(x.condition) || x.condition.type !== 'untilProposalPasses') return null;
            return { type: 'setPointsLockUntil', condition: { type: 'untilProposalPasses' } };
        case 'clearPointsLock':
            return { type: 'clearPointsLock' };
        case 'setTurnOrder':
            if (x.mode !== 'forward' && x.mode !== 'reverse' && x.mode !== 'randomOnce') return null;
            return { type: 'setTurnOrder', mode: x.mode };
        case 'setVotingThreshold':
            if (x.threshold !== 'majority' && x.threshold !== 'unanimous' && x.threshold !== 'any') return null;
            return { type: 'setVotingThreshold', threshold: x.threshold };
        case 'rollDice':
            return typeof x.faces === 'number' && x.faces >= 2 ? { type: 'rollDice', faces: x.faces } : null;
        default:
            return null;
    }
}

function parseRuleNode(x: unknown): RuleNode | null {
    if (!isRecord(x)) return null;
    const when = parseWhen(x.when);
    const who = parseWho(x.who);
    if (!when || !who || !Array.isArray(x.then)) return null;
    const then: ThenEffect[] = [];
    for (const t of x.then) {
        const e = parseThenEffect(t);
        if (!e) return null;
        then.push(e);
    }
    return { when, who, then };
}

export function parseProposalKind(raw: unknown): ProposalKind | null {
    if (!isRecord(raw) || typeof raw.type !== 'string') return null;
    switch (raw.type) {
        case 'addRule': {
            if (typeof raw.title !== 'string' || typeof raw.mutable !== 'boolean') return null;
            const dsl = parseRuleNode(raw.dsl);
            return dsl ? { type: 'addRule', title: raw.title, mutable: raw.mutable, dsl } : null;
        }
        case 'repealRule':
            return typeof raw.targetRuleId === 'string' ? { type: 'repealRule', targetRuleId: raw.targetRuleId } : null;
        case 'amendRule': {
            if (typeof raw.targetRuleId !== 'string' || typeof raw.title !== 'string') return null;
            const dsl = parseRuleNode(raw.dsl);
            return dsl ? { type: 'amendRule', targetRuleId: raw.targetRuleId, title: raw.title, dsl } : null;
        }
        case 'flipMutable':
            return typeof raw.targetRuleId === 'string' && typeof raw.mutable === 'boolean'
                ? { type: 'flipMutable', targetRuleId: raw.targetRuleId, mutable: raw.mutable }
                : null;
        case 'executeEffects': {
            if (typeof raw.title !== 'string' || !Array.isArray(raw.effects)) return null;
            const effects: ThenEffect[] = [];
            for (const e of raw.effects) {
                const ef = parseThenEffect(e);
                if (!ef) return null;
                effects.push(ef);
            }
            return { type: 'executeEffects', title: raw.title, effects };
        }
        default:
            return null;
    }
}
