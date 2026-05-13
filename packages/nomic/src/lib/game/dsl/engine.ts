import type { GameEvent, GameRecord, NomicGameState } from '$lib/game/types';
import type { RuleNode, ThenEffect, WhoSubject } from './types';
import { mulberry32, nextRandom } from '$lib/game/rng';

export interface EventContext {
    proposerId: string | null;
    proposalId: string | null;
    votesFor: string[];
    votesAgainst: string[];
}

function sortIds(ids: string[]): string[] {
    return [...ids].sort();
}

export function resolveWho(subject: WhoSubject, game: NomicGameState, eventCtx: EventContext): string[] {
    const bySlot = [...game.players].sort((a, b) => a.slotIndex - b.slotIndex);
    const ids = () => bySlot.map((p) => p.id);

    const currentId = game.turn.turnOrder[game.turn.currentIndex] ?? null;

    switch (subject.type) {
        case 'proposer':
            return eventCtx.proposerId ? [eventCtx.proposerId] : [];
        case 'votersFor':
            return sortIds(eventCtx.votesFor);
        case 'votersAgainst':
            return sortIds(eventCtx.votesAgainst);
        case 'currentPlayer':
            return currentId ? [currentId] : [];
        case 'allExceptSubject': {
            const inner = new Set(resolveWho(subject.inner, game, eventCtx));
            return sortIds(ids().filter((id) => !inner.has(id)));
        }
        case 'pointsLeader': {
            let best = -Infinity;
            for (const p of bySlot) best = Math.max(best, p.score);
            const leaders = bySlot.filter((p) => p.score === best);
            if (leaders.length === 0) return [];
            return [leaders.sort((a, b) => a.slotIndex - b.slotIndex)[0]!.id];
        }
        case 'pointsTrailer': {
            let worst = Infinity;
            for (const p of bySlot) worst = Math.min(worst, p.score);
            const trailers = bySlot.filter((p) => p.score === worst);
            if (trailers.length === 0) return [];
            return [trailers.sort((a, b) => a.slotIndex - b.slotIndex)[0]!.id];
        }
        case 'abovePoints':
            return sortIds(bySlot.filter((p) => p.score > subject.n).map((p) => p.id));
        case 'belowPoints':
            return sortIds(bySlot.filter((p) => p.score < subject.n).map((p) => p.id));
        default:
            return [];
    }
}

function matchesWhen(rule: RuleNode, event: GameEvent, game: NomicGameState, eventCtx: EventContext): boolean {
    const w = rule.when;
    switch (w.type) {
        case 'proposalPassed':
            return event.type === 'proposalPassed';
        case 'proposalFailed':
            return event.type === 'proposalFailed';
        case 'turnOf': {
            if (event.type !== 'turnAdvanced') return false;
            if (w.kind === 'any') return true;
            const cur = game.turn.turnOrder[game.turn.currentIndex];
            const idx = game.players.find((p) => p.id === cur)?.slotIndex;
            return idx === w.playerSlotIndex;
        }
        case 'playerReachedPoints': {
            if (event.type !== 'pointsChanged') return false;
            const score = event.newScore;
            return w.comparison === '>=' ? score >= w.n : score <= w.n;
        }
        case 'pointsDelta': {
            if (event.type !== 'pointsChanged') return false;
            if (event.direction !== w.direction) return false;
            if (w.minAbsN != null && Math.abs(event.delta) < w.minAbsN) return false;
            return true;
        }
        case 'diceRolled': {
            if (event.type !== 'diceRolled') return false;
            if (w.faces != null && event.faces !== w.faces) return false;
            return true;
        }
        default:
            return false;
    }
}

function applyThenToPlayer(
    record: GameRecord,
    playerId: string,
    effects: ThenEffect[],
    queue: GameEvent[]
): void {
    const game = record.nomic;
    const p = game.players.find((x) => x.id === playerId);
    if (!p) return;

    for (const e of effects) {
        switch (e.type) {
            case 'adjustPoints': {
                if (e.delta > 0 && p.cannotEarnUntil != null) {
                    continue;
                }
                const prev = p.score;
                p.score += e.delta;
                queue.push({
                    type: 'pointsChanged',
                    playerId,
                    delta: e.delta,
                    direction: e.delta >= 0 ? 'earn' : 'lose',
                    prevScore: prev,
                    newScore: p.score
                });
                break;
            }
            case 'setPointsLockUntil':
                p.cannotEarnUntil = e.condition;
                break;
            case 'clearPointsLock':
                p.cannotEarnUntil = null;
                break;
            case 'setTurnOrder': {
                const named = game.players.filter((x) => x.name).map((x) => x.id);
                if (e.mode === 'forward') {
                    game.turn.turnOrder = named;
                } else if (e.mode === 'reverse') {
                    game.turn.turnOrder = [...named].reverse();
                } else {
                    const rng = mulberry32(record.rngSeed);
                    for (let i = 0; i < record.rngCounter; i++) nextRandom(rng);
                    const shuffled = [...named];
                    for (let i = shuffled.length - 1; i > 0; i--) {
                        const j = Math.floor(nextRandom(rng) * (i + 1));
                        [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
                    }
                    record.rngCounter += shuffled.length;
                    game.turn.turnOrder = shuffled;
                }
                game.turn.currentIndex = 0;
                queue.push({ type: 'turnAdvanced' });
                break;
            }
            case 'setVotingThreshold':
                game.votingThreshold = e.threshold;
                break;
            case 'rollDice': {
                const rng = mulberry32(record.rngSeed);
                for (let i = 0; i < record.rngCounter; i++) nextRandom(rng);
                const value = 1 + Math.floor(nextRandom(rng) * e.faces);
                record.rngCounter += 1;
                queue.push({
                    type: 'diceRolled',
                    rollerId: playerId,
                    faces: e.faces,
                    value
                });
                break;
            }
            default:
                break;
        }
    }
}

const MAX_EVENT_DEPTH = 32;

/** Apply standing rules in stable rule-id order; mutates `record.nomic` and players. Returns log lines. */
export function dispatchGameEvents(
    record: GameRecord,
    initialEvents: GameEvent[],
    eventCtx: EventContext
): string[] {
    const lines: string[] = [];
    const queue = [...initialEvents];
    let depth = 0;
    const game = record.nomic;

    while (queue.length > 0 && depth < MAX_EVENT_DEPTH) {
        depth += 1;
        const event = queue.shift()!;
        const rules = [...game.rules].sort((a, b) => a.id.localeCompare(b.id));

        for (const rule of rules) {
            if (!matchesWhen(rule.dsl, event, game, eventCtx)) continue;
            const targets = resolveWho(rule.dsl.who, game, eventCtx);
            for (const pid of sortIds(targets)) {
                applyThenToPlayer(record, pid, rule.dsl.then, queue);
            }
            lines.push(`Rule "${rule.title}" fired on ${event.type}`);
        }

        if (event.type === 'proposalPassed') {
            for (const pl of game.players) {
                if (pl.cannotEarnUntil?.type === 'untilProposalPasses') {
                    pl.cannotEarnUntil = null;
                }
            }
        }
    }

    return lines;
}
