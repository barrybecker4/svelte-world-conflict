import type { GameEvent } from '$lib/game/types';
import type { ThenEffect, WhenTrigger, WhoSubject } from './types';

export function describeWhen(w: WhenTrigger): string {
    switch (w.type) {
        case 'proposalPassed':
            return 'When a proposal passes';
        case 'proposalFailed':
            return 'When a proposal fails';
        case 'turnOf':
            return w.kind === 'any'
                ? "When it is any player's turn"
                : `When it is player ${(w.playerSlotIndex ?? 0) + 1}'s turn`;
        case 'playerReachedPoints':
            return `When any player reaches ${w.comparison === '>=' ? 'at least' : 'at most'} ${w.n} points`;
        case 'pointsDelta':
            return w.direction === 'earn'
                ? `When any player earns points${w.minAbsN != null ? ` (at least ${w.minAbsN})` : ''}`
                : `When any player loses points${w.minAbsN != null ? ` (at least ${w.minAbsN})` : ''}`;
        case 'diceRolled':
            return `When dice are rolled${w.faces ? ` (${w.faces}-sided)` : ''}`;
        default:
            return 'When (unknown)';
    }
}

export function describeWho(w: WhoSubject): string {
    switch (w.type) {
        case 'proposer':
            return 'the proposer';
        case 'votersFor':
            return 'players who voted For';
        case 'votersAgainst':
            return 'players who voted Against';
        case 'currentPlayer':
            return 'the current player';
        case 'allExceptSubject':
            return `all players except ${describeWho(w.inner)}`;
        case 'pointsLeader':
            return 'the player with the most points';
        case 'pointsTrailer':
            return 'the player with the fewest points';
        case 'abovePoints':
            return `any player above ${w.n} points`;
        case 'belowPoints':
            return `any player below ${w.n} points`;
        default:
            return 'players';
    }
}

export function describeThen(effects: ThenEffect[]): string {
    return effects
        .map((e) => {
            switch (e.type) {
                case 'adjustPoints':
                    return e.delta >= 0 ? `earn ${e.delta} points` : `lose ${-e.delta} points`;
                case 'setPointsLockUntil':
                    return 'cannot earn points until the next proposal passes';
                case 'clearPointsLock':
                    return 'clear points lock';
                case 'setTurnOrder':
                    return `turn order becomes ${e.mode}`;
                case 'setVotingThreshold':
                    return `voting threshold becomes ${e.threshold}`;
                case 'rollDice':
                    return `roll ${e.faces}-sided dice`;
                default:
                    return 'effect';
            }
        })
        .join('; then ');
}

export function describeRuleSentence(when: WhenTrigger, who: WhoSubject, then: ThenEffect[]): string {
    return `${describeWhen(when)}, apply to ${describeWho(who)}: ${describeThen(then)}.`;
}

export function formatEvent(ev: GameEvent): string {
    switch (ev.type) {
        case 'proposalPassed':
            return `Proposal passed (${ev.proposalId})`;
        case 'proposalFailed':
            return `Proposal failed (${ev.proposalId})`;
        case 'turnAdvanced':
            return 'Turn advanced';
        case 'pointsChanged':
            return `Points ${ev.direction} for a player (${ev.delta})`;
        case 'diceRolled':
            return `Dice rolled: ${ev.value} (${ev.faces}-sided)`;
        default:
            return 'Event';
    }
}
