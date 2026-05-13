import type {
    ActiveProposal,
    GameRecord,
    ProposalKind,
    QueuedProposal,
    VoteChoice,
    NomicPlayer,
    GameEvent
} from '$lib/game/types';
import { playerIdFromSlot } from '$lib/game/types';
import type { StandingRule, ThenEffect } from '$lib/game/dsl/types';
import { dispatchGameEvents, type EventContext } from '$lib/game/dsl/engine';
import { VOTE_WINDOW_MS } from '$lib/game/constants';
import { mulberry32, nextRandom } from '$lib/game/rng';

function syncPlayers(record: GameRecord): void {
    record.players = record.nomic.players;
}

function namedPlayers(record: GameRecord): NomicPlayer[] {
    return record.nomic.players.filter((p) => p.name);
}

export function advanceTurn(record: GameRecord): void {
    const t = record.nomic.turn;
    const n = t.turnOrder.length;
    if (n === 0) return;
    t.currentIndex = (t.currentIndex + 1) % n;
    syncPlayers(record);
}

function tallyVotes(
    record: GameRecord,
    proposal: ActiveProposal
): { for: number; against: number; abstain: number; eligible: number } {
    const voters = namedPlayers(record);
    let forC = 0;
    let against = 0;
    let abstain = 0;
    for (const p of voters) {
        const v = proposal.votes[p.id];
        if (v === 'FOR') forC++;
        else if (v === 'AGAINST') against++;
        else if (v === 'ABSTAIN') abstain++;
    }
    return { for: forC, against, abstain, eligible: voters.length };
}

export function proposalPasses(record: GameRecord, proposal: ActiveProposal): boolean {
    const th = record.nomic.votingThreshold;
    const { for: f, against: a, eligible } = tallyVotes(record, proposal);
    if (th === 'any') return f >= 1;
    if (th === 'unanimous') {
        if (eligible === 0) return false;
        return f === eligible && a === 0;
    }
    return f > a;
}

export function proposalFailsByVotes(record: GameRecord, proposal: ActiveProposal): boolean {
    const th = record.nomic.votingThreshold;
    const { for: f, against: a, eligible } = tallyVotes(record, proposal);
    if (th === 'any') return f === 0 && a >= 1;
    if (th === 'unanimous') return a >= 1 || (eligible > 0 && f < eligible);
    return a > f;
}

function votesLists(proposal: ActiveProposal): { forIds: string[]; againstIds: string[] } {
    const forIds: string[] = [];
    const againstIds: string[] = [];
    for (const [pid, v] of Object.entries(proposal.votes)) {
        if (v === 'FOR') forIds.push(pid);
        if (v === 'AGAINST') againstIds.push(pid);
    }
    forIds.sort();
    againstIds.sort();
    return { forIds, againstIds };
}

function findRule(record: GameRecord, id: string): StandingRule | undefined {
    return record.nomic.rules.find((r) => r.id === id);
}

export function validateProposalKind(record: GameRecord, kind: ProposalKind): string | null {
    switch (kind.type) {
        case 'repealRule': {
            const r = findRule(record, kind.targetRuleId);
            if (!r) return 'Unknown rule';
            if (!r.mutable) return 'That rule is immutable; use a meta proposal to make it mutable first';
            return null;
        }
        case 'amendRule': {
            const r = findRule(record, kind.targetRuleId);
            if (!r) return 'Unknown rule';
            if (!r.mutable) return 'That rule is immutable';
            return null;
        }
        case 'flipMutable': {
            const r = findRule(record, kind.targetRuleId);
            if (!r) return 'Unknown rule';
            return null;
        }
        default:
            return null;
    }
}

function applyKindOnPass(record: GameRecord, proposal: ActiveProposal, now: number): void {
    const kind = proposal.kind;
    const log = (m: string) => record.activity.push({ at: now, message: m });

    switch (kind.type) {
        case 'addRule': {
            const id = `rule-${now}-${Math.floor(nextRandom(mulberry32(record.rngSeed + record.rngCounter)) * 1e6)}`;
            record.rngCounter += 1;
            const rule: StandingRule = {
                id,
                title: kind.title,
                mutable: kind.mutable,
                dsl: kind.dsl
            };
            record.nomic.rules.push(rule);
            log(`Rule added: ${kind.title}`);
            break;
        }
        case 'repealRule': {
            record.nomic.rules = record.nomic.rules.filter((r) => r.id !== kind.targetRuleId);
            log(`Rule repealed: ${kind.targetRuleId}`);
            break;
        }
        case 'amendRule': {
            const r = findRule(record, kind.targetRuleId);
            if (r) {
                r.title = kind.title;
                r.dsl = kind.dsl;
                log(`Rule amended: ${kind.title}`);
            }
            break;
        }
        case 'flipMutable': {
            const r = findRule(record, kind.targetRuleId);
            if (r) {
                r.mutable = kind.mutable;
                log(`Rule ${kind.targetRuleId} mutable=${kind.mutable}`);
            }
            break;
        }
        case 'executeEffects': {
            const pid = proposal.proposedBy;
            for (const e of kind.effects) {
                applySingleEffect(record, pid, e, now);
            }
            log(`Executed: ${kind.title}`);
            break;
        }
        default:
            break;
    }
}

function applySingleEffect(record: GameRecord, defaultPlayerId: string, e: ThenEffect, now: number): void {
    const queue: GameEvent[] = [];
    const game = record.nomic;
    const p = game.players.find((x) => x.id === defaultPlayerId);
    if (!p && e.type === 'adjustPoints') return;

    if (e.type === 'adjustPoints' && p) {
        if (e.delta > 0 && p.cannotEarnUntil) return;
        const prev = p.score;
        p.score += e.delta;
        queue.push({
            type: 'pointsChanged',
            playerId: p.id,
            delta: e.delta,
            direction: e.delta >= 0 ? 'earn' : 'lose',
            prevScore: prev,
            newScore: p.score
        });
    } else if (e.type === 'setPointsLockUntil' && p) {
        p.cannotEarnUntil = e.condition;
    } else if (e.type === 'clearPointsLock' && p) {
        p.cannotEarnUntil = null;
    } else if (e.type === 'setTurnOrder') {
        const named = game.players.filter((x) => x.name).map((x) => x.id);
        if (e.mode === 'forward') game.turn.turnOrder = named;
        else if (e.mode === 'reverse') game.turn.turnOrder = [...named].reverse();
        else {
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
    } else if (e.type === 'setVotingThreshold') {
        game.votingThreshold = e.threshold;
    } else if (e.type === 'rollDice' && p) {
        const rng = mulberry32(record.rngSeed);
        for (let i = 0; i < record.rngCounter; i++) nextRandom(rng);
        const value = 1 + Math.floor(nextRandom(rng) * e.faces);
        record.rngCounter += 1;
        queue.push({ type: 'diceRolled', rollerId: p.id, faces: e.faces, value });
        record.activity.push({ at: now, message: `${p.name} rolled ${value} (${e.faces}-sided)` });
    }

    const ctx: EventContext = {
        proposerId: null,
        proposalId: null,
        votesFor: [],
        votesAgainst: []
    };
    if (queue.length) {
        dispatchGameEvents(record, queue, ctx);
    }
}

function openProposalFromQueued(record: GameRecord, q: QueuedProposal, now: number): void {
    const active: ActiveProposal = {
        id: q.id,
        title: q.title,
        kind: q.kind,
        proposedBy: q.proposedBy,
        votes: {},
        openedAt: now,
        deadlineAt: now + VOTE_WINDOW_MS
    };
    record.nomic.activeProposal = active;
    record.activity.push({ at: now, message: `Voting opened: ${q.title}` });
}

export function dequeueAndOpen(record: GameRecord, now: number): void {
    if (record.nomic.activeProposal) return;
    const next = record.nomic.queue.shift();
    if (next) openProposalFromQueued(record, next, now);
}

export function resolveActiveProposalIfDue(record: GameRecord, now: number): boolean {
    const ap = record.nomic.activeProposal;
    if (!ap) return false;
    const overdue = now >= ap.deadlineAt;
    const decidedEarly =
        !overdue && (proposalPasses(record, ap) || proposalFailsByVotes(record, ap));
    if (!overdue && !decidedEarly) return false;

    const passed = proposalPasses(record, ap);
    const { forIds, againstIds } = votesLists(ap);
    const ctx: EventContext = {
        proposerId: ap.proposedBy,
        proposalId: ap.id,
        votesFor: forIds,
        votesAgainst: againstIds
    };

    if (passed) {
        const err = validateProposalKind(record, ap.kind);
        if (err) {
            record.activity.push({ at: now, message: `Proposal blocked: ${err}` });
            const lines = dispatchGameEvents(record, [{ type: 'proposalFailed', proposalId: ap.id }], ctx);
            for (const line of lines) record.activity.push({ at: now, message: line });
            record.activity.push({ at: now, message: `Proposal failed (blocked): ${ap.title}` });
        } else {
            applyKindOnPass(record, ap, now);
            const lines = dispatchGameEvents(record, [{ type: 'proposalPassed', proposalId: ap.id }], ctx);
            for (const line of lines) record.activity.push({ at: now, message: line });
            record.activity.push({ at: now, message: `Proposal passed: ${ap.title}` });
        }
    } else {
        const lines = dispatchGameEvents(record, [{ type: 'proposalFailed', proposalId: ap.id }], ctx);
        for (const line of lines) record.activity.push({ at: now, message: line });
        record.activity.push({ at: now, message: `Proposal failed: ${ap.title}` });
    }

    record.nomic.activeProposal = null;
    record.nomic.lastResolvedAt = now;
    advanceTurn(record);
    dequeueAndOpen(record, now);
    syncPlayers(record);
    return true;
}

export function submitProposal(
    record: GameRecord,
    proposerSlotIndex: number,
    title: string,
    kind: ProposalKind,
    now: number
): string | null {
    if (record.status !== 'ACTIVE') return 'Game is not active';
    resolveActiveProposalIfDue(record, now);
    const pid = playerIdFromSlot(proposerSlotIndex);
    const pl = record.nomic.players.find((x) => x.id === pid);
    if (!pl?.name) return 'Not in game';

    const err = validateProposalKind(record, kind);
    if (err) return err;

    const q: QueuedProposal = {
        id: `prop-${now}-${Math.floor(Math.random() * 1e6)}`,
        title,
        kind,
        proposedBy: pid,
        queuedAt: now
    };

    if (!record.nomic.activeProposal) {
        openProposalFromQueued(record, q, now);
    } else {
        record.nomic.queue.push(q);
        record.activity.push({ at: now, message: `Proposal queued: ${title}` });
    }
    syncPlayers(record);
    return null;
}

export function castVote(
    record: GameRecord,
    voterSlotIndex: number,
    choice: VoteChoice,
    now: number
): string | null {
    if (record.status !== 'ACTIVE') return 'Game is not active';
    resolveActiveProposalIfDue(record, now);
    const ap = record.nomic.activeProposal;
    if (!ap) return 'No active vote';
    if (now > ap.deadlineAt) return 'Voting closed';
    const pid = playerIdFromSlot(voterSlotIndex);
    const p = record.nomic.players.find((x) => x.id === pid);
    if (!p?.name) return 'Not in game';
    ap.votes[pid] = choice;
    record.activity.push({ at: now, message: `${p.name} voted ${choice}` });
    resolveActiveProposalIfDue(record, now);
    syncPlayers(record);
    return null;
}
