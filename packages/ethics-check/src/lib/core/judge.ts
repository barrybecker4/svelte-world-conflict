import type { ActiveTurn, EthicsGameState, GameRecord, TurnLogEntry, VerdictVote } from './types';

export interface JudgeDecision {
    verdict: VerdictVote;
    reason: string;
}

const CONDITION_RE = /\b(if|unless|when|only|depends on)\b/i;

/**
 * Phase-1 stub: sincere by default; short Depends reasons look like a dodge.
 * Phase 3 replaces this with the full scorer.
 */
export function stubJudgeDecision(active: ActiveTurn): JudgeDecision {
    if (active.answer === 'DEPENDS') {
        const reason = (active.dependsReason ?? '').trim();
        const words = reason.split(/\s+/).filter(Boolean);
        if (words.length < 3) {
            return {
                verdict: 'BLUFF',
                reason: 'The Depends reason was too thin to count as a real tradeoff.'
            };
        }
    }
    return {
        verdict: 'SINCERE',
        reason: 'No strong evidence against the answer.'
    };
}

function dependsQuality(reason: string | null | undefined): number {
    const text = (reason ?? '').trim();
    if (!text) return -2;
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length < 3) return -2;
    if (/^(it )?depends\.?$/i.test(text) || /^(maybe|idk|yes or no)\.?$/i.test(text)) return -2;
    if (CONDITION_RE.test(text)) return 1.5;
    if (words.length >= 6) return 0.5;
    return 0;
}

function pleaQuality(text: string | null | undefined): number {
    const t = (text ?? '').trim();
    if (!t) return -0.5;
    if (/^i (was|am) honest\.?$/i.test(t) || /^because i said so\.?$/i.test(t)) return -1;
    if (CONDITION_RE.test(t)) return 1;
    if (t.split(/\s+/).filter(Boolean).length >= 8) return 0.5;
    return 0;
}

function priorForAnswer(
    expected: { YES: number; NO: number; DEPENDS: number } | undefined,
    answer: string
): number {
    if (!expected) return 0.33;
    if (answer === 'YES') return expected.YES;
    if (answer === 'NO') return expected.NO;
    return expected.DEPENDS;
}

function buildPlayerSketch(log: TurnLogEntry[], answeringSlot: number) {
    const prior = log.filter(e => e.answeringSlot === answeringSlot);
    let yes = 0;
    let no = 0;
    let depends = 0;
    let virtuous = 0;
    let virtuousKnown = 0;
    const byTag = new Map<string, { yes: number; no: number; depends: number; n: number }>();

    return {
        count: prior.length,
        prior,
        noteAnswer(answer: string, tags: string[], virtuousAnswer: string | undefined) {
            if (answer === 'YES') yes += 1;
            else if (answer === 'NO') no += 1;
            else depends += 1;
            if (virtuousAnswer && virtuousAnswer !== 'MIXED') {
                virtuousKnown += 1;
                if (answer === virtuousAnswer) virtuous += 1;
            }
            for (const tag of tags) {
                const cur = byTag.get(tag) ?? { yes: 0, no: 0, depends: 0, n: 0 };
                cur.n += 1;
                if (answer === 'YES') cur.yes += 1;
                else if (answer === 'NO') cur.no += 1;
                else cur.depends += 1;
                byTag.set(tag, cur);
            }
        },
        rates() {
            const n = Math.max(1, yes + no + depends);
            return {
                yes: yes / n,
                no: no / n,
                depends: depends / n,
                virtuousRate: virtuousKnown > 0 ? virtuous / virtuousKnown : null
            };
        },
        tagLean(tags: string[]) {
            let yesN = 0;
            let noN = 0;
            let depN = 0;
            let n = 0;
            for (const tag of tags) {
                const cur = byTag.get(tag);
                if (!cur) continue;
                yesN += cur.yes;
                noN += cur.no;
                depN += cur.depends;
                n += cur.n;
            }
            return n > 0 ? { yes: yesN / n, no: noN / n, depends: depN / n, n } : null;
        }
    };
}

export type DilemmaJudgeMeta = {
    virtuousAnswer: 'YES' | 'NO' | 'DEPENDS' | 'MIXED';
    temptation: 'low' | 'medium' | 'high';
    dependsFriendly: boolean;
    expected: { YES: number; NO: number; DEPENDS: number };
    /** Copied from the Dilemma catalog for history / tag lean scoring. */
    tags: string[];
};

export type JudgeMetaLookup = (dilemmaId: string) => DilemmaJudgeMeta | undefined;

/**
 * Full rule-based judge. Defaults to Sincere when evidence is thin.
 */
export function scoreJudgeDecision(
    game: GameRecord,
    getMeta: JudgeMetaLookup
): JudgeDecision {
    const state = game.ethicsState;
    const a = state.active;
    if (!a || !a.dilemmaId || !a.answer || a.answeringSlot === null) {
        return { verdict: 'SINCERE', reason: 'No strong evidence against the answer.' };
    }

    const meta = getMeta(a.dilemmaId);
    const tags = meta?.tags ?? [];
    const sketch = buildPlayerSketch(state.turnLog, a.answeringSlot);
    for (const entry of sketch.prior) {
        const m = getMeta(entry.dilemmaId);
        sketch.noteAnswer(entry.answer, m?.tags ?? tags, m?.virtuousAnswer);
    }

    let suspicion = 0;
    let strongest: { weight: number; reason: string } = {
        weight: 0,
        reason: 'No strong evidence against the answer.'
    };

    function add(weight: number, reason: string) {
        suspicion += weight;
        if (Math.abs(weight) >= Math.abs(strongest.weight)) {
            strongest = { weight, reason };
        }
    }

    const prior = priorForAnswer(meta?.expected, a.answer);
    if (prior < 0.2) add(0.6, 'That answer is uncommon for this Dilemma.');
    else if (prior < 0.3) add(0.3, 'That answer is a bit surprising for this Dilemma.');

    const virtuous = meta?.virtuousAnswer;
    const temptation = meta?.temptation ?? 'medium';
    if (
        virtuous &&
        virtuous !== 'MIXED' &&
        a.answer === virtuous &&
        a.answer !== 'DEPENDS'
    ) {
        const boost = temptation === 'high' ? 1.4 : temptation === 'medium' ? 0.7 : 0.2;
        add(boost, 'Claiming the virtuous answer is easy on this Dilemma.');
    }

    if (a.answer === 'DEPENDS') {
        const dq = dependsQuality(a.dependsReason);
        if (dq < 0) add(1.2, 'The Depends reason was too thin to count as a real tradeoff.');
        else if (dq > 0) add(-dq, 'The Depends reason named a concrete condition.');
        if (meta?.dependsFriendly) add(-0.4, 'This Dilemma often lands on Depends.');
    }

    const rates = sketch.rates();
    if (sketch.count >= 3 && rates.virtuousRate !== null) {
        if (rates.virtuousRate < 0.35 && virtuous && virtuous !== 'MIXED' && a.answer === virtuous) {
            add(1.6, 'Earlier answers were less scrupulous than this virtue claim.');
        }
        if (rates.virtuousRate > 0.75 && virtuous && virtuous !== 'MIXED' && a.answer === virtuous) {
            add(-1.0, 'This fits a consistent scrupulous pattern.');
        }
    }

    // Contradiction: earlier admitted non-virtuous on overlapping tags, now claims virtue.
    if (virtuous && virtuous !== 'MIXED' && a.answer === virtuous && sketch.count >= 1) {
        const lean = sketch.tagLean(tags);
        if (lean && lean.n >= 2) {
            const virtuousShare =
                virtuous === 'YES' ? lean.yes : virtuous === 'NO' ? lean.no : lean.depends;
            if (virtuousShare < 0.35) {
                add(1.5, 'Earlier answers on similar topics do not match this claim.');
            }
        }
    }

    const defenseAdj = pleaQuality(a.defense);
    if (defenseAdj !== 0) {
        add(-defenseAdj, defenseAdj > 0 ? 'The defense named a concrete condition.' : 'The defense did not engage the challenge.');
    }
    const rebuttalAdj = pleaQuality(a.rebuttal);
    if (rebuttalAdj < 0) add(0.2, 'The rebuttal added little beyond the challenge.');

    // Mild late-game caution only.
    const answerHand = state.hands[String(a.answeringSlot)]?.length ?? 0;
    if (answerHand <= 2) add(0.25, 'Late-game answers invite a closer look.');

    if (suspicion >= 1.8) {
        return {
            verdict: 'BLUFF',
            reason: strongest.weight > 0 ? strongest.reason : 'The pattern of answers looks like a bluff.'
        };
    }
    return {
        verdict: 'SINCERE',
        reason: strongest.weight < 0 ? strongest.reason : 'No strong evidence against the answer.'
    };
}

export function decideJudgeVerdict(
    game: GameRecord,
    getMeta?: JudgeMetaLookup
): JudgeDecision {
    if (getMeta) return scoreJudgeDecision(game, getMeta);
    // Without metadata (tests with fake dilemma ids), keep the Phase-1 stub.
    return stubJudgeDecision(game.ethicsState.active!);
}

/** Prefer the full scorer when metadata is available for the active Dilemma. */
export function decideJudgeVerdictWithMeta(
    game: GameRecord,
    getMeta: JudgeMetaLookup
): JudgeDecision {
    const id = game.ethicsState.active?.dilemmaId;
    if (id && getMeta(id)) return scoreJudgeDecision(game, getMeta);
    return stubJudgeDecision(game.ethicsState.active!);
}

export function applyJudgeVerdictToActive(state: EthicsGameState, decision: JudgeDecision): void {
    state.judgeVerdict = decision.verdict;
    state.judgeReason = decision.reason;
    const a = state.active;
    if (!a) return;
    a.voteReveal = true;
    a.votes = { judge: decision.verdict };
}
