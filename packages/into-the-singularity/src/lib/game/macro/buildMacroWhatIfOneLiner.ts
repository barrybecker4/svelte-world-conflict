import type { GameEvent, MacroHistorySnapshot } from '$lib/game/types';
import { getMilestone } from '$lib/game/techTree/techTree';
import type { MacroRecapContext, MacroRecapHistoryEntry } from './buildMacroRecapHighlights';
import { deterministicPickVariant, tryWhatIfFromEventLog } from './whatIfFromEventLog';

export interface MacroWhatIfOneLinerContext extends MacroRecapContext {
    eventLog?: readonly GameEvent[];
    /** Picks among multiple macro/milestone templates; use gameId when available. */
    variantSalt?: string;
}

function asNumber(v: unknown): number | undefined {
    return typeof v === 'number' && !Number.isNaN(v) ? v : undefined;
}

function pickIndicators(entry: MacroRecapHistoryEntry): Partial<MacroHistorySnapshot> {
    const ind = entry.indicators;
    if (!ind || typeof ind !== 'object') return {};
    return ind as Partial<MacroHistorySnapshot>;
}

type MetricKey = 'ai' | 'btc' | 'inf' | 'unemp';

const METRIC_PRIORITY: MetricKey[] = ['ai', 'btc', 'inf', 'unemp'];

const METRIC_LINES: Record<MetricKey, readonly string[]> = {
    ai: [
        'If AI workforce share had climbed more slowly, the late game might have played out on a different timeline.',
        'A longer runway where humans retained more marginal tasks could have delayed the winner-take-all stretch.',
        'Slower automation diffusion might have left more room for industrial strategy before the endgame compressed everything.'
    ],
    btc: [
        'A flatter arc for Bitcoin adoption could have reshaped monetary stress and margins in the final acts.',
        'If BTC adoption had stalled mid-run, whoever sized liquidity risk wrong might have been the story instead of whoever scaled fastest.',
        'A softer shift toward hard-money pricing could have rewritten which balance sheets survived the volatility clusters.'
    ],
    inf: [
        'If inflation had stayed closer to its early-game range, policy tradeoffs might have been less punishing.',
        'A calmer price level path could have let rates peak lower—and kept distressed names out of the graveyard column.',
        'Less persistent inflation might have changed when voters forced austerity versus when they green-lit stimulus.'
    ],
    unemp: [
        'A steadier labor market could have changed how companies weathered the worst shocks.',
        'If joblessness had not spiked as hard, consumer demand—and political appetite for risk—might have followed a gentler slope.',
        'Tighter labor slack might have meant fewer desperate pivots and more patience for long-horizon bets.'
    ]
};

function normalizedSwing(a0: number, a1: number, scale: number): number {
    return Math.abs(a1 - a0) / scale;
}

function pickDominantMetric(
    first: Partial<MacroHistorySnapshot>,
    last: Partial<MacroHistorySnapshot>
): MetricKey | null {
    type Cand = { key: MetricKey; score: number };
    const cands: Cand[] = [];

    const ai0 = asNumber(first.aiWorkforcePercentage);
    const ai1 = asNumber(last.aiWorkforcePercentage);
    if (ai0 !== undefined && ai1 !== undefined) {
        cands.push({ key: 'ai', score: normalizedSwing(ai0, ai1, 1) });
    }

    const btc0 = asNumber(first.bitcoinAdoption);
    const btc1 = asNumber(last.bitcoinAdoption);
    if (btc0 !== undefined && btc1 !== undefined) {
        cands.push({ key: 'btc', score: normalizedSwing(btc0, btc1, 100) });
    }

    const inf0 = asNumber(first.inflationRate);
    const inf1 = asNumber(last.inflationRate);
    if (inf0 !== undefined && inf1 !== undefined) {
        cands.push({ key: 'inf', score: normalizedSwing(inf0, inf1, 15) });
    }

    const u0 = asNumber(first.unemploymentRate);
    const u1 = asNumber(last.unemploymentRate);
    if (u0 !== undefined && u1 !== undefined) {
        cands.push({ key: 'unemp', score: normalizedSwing(u0, u1, 15) });
    }

    if (cands.length === 0) return null;

    let best = cands[0];
    for (let i = 1; i < cands.length; i++) {
        const c = cands[i];
        if (c.score > best.score) {
            best = c;
        } else if (c.score === best.score) {
            const bi = METRIC_PRIORITY.indexOf(best.key);
            const ci = METRIC_PRIORITY.indexOf(c.key);
            if (ci < bi) best = c;
        }
    }
    return best.key;
}

/**
 * Single speculative counterfactual line derived from events and macro history (not a simulation).
 */
export function buildMacroWhatIfOneLiner(ctx: MacroWhatIfOneLinerContext): string {
    const salt = ctx.variantSalt ?? '';
    const history = ctx.macroHistory ?? [];
    const milestoneIds = ctx.achievedMilestones ?? [];

    if (ctx.eventLog && ctx.eventLog.length > 0) {
        const fromEvents = tryWhatIfFromEventLog({
            eventLog: ctx.eventLog,
            endReason: ctx.endReason,
            extinctionReached: ctx.extinctionReached,
            variantSalt: salt
        });
        if (fromEvents != null) return fromEvents;
    }

    if (history.length >= 2) {
        const first = pickIndicators(history[0]);
        const last = pickIndicators(history[history.length - 1]);
        const key = pickDominantMetric(first, last);
        if (key != null) {
            return deterministicPickVariant(METRIC_LINES[key], salt, `metric:${key}`);
        }
    }

    if (milestoneIds.length > 0) {
        const lastId = milestoneIds[milestoneIds.length - 1];
        const name = getMilestone(lastId)?.name ?? lastId;
        return deterministicPickVariant(
            [
                `With ${name} already in play, a slower automation path could have rewritten the finish.`,
                `Once ${name} landed, the strategic menu narrowed—delay that unlock and the whole competitive map might shift.`,
                `${name} changed what “reasonable risk” meant; arrive at it later, and different operators might have still been liquid.`
            ],
            salt,
            `milestone:${lastId}`
        );
    }

    return deterministicPickVariant(
        [
            'Too little macro history for a counterfactual teaser.',
            'The tape is too thin here—another run with fuller snapshots would surface a sharper alternate story.',
            'Not enough macro samples to pin a fair what-if; the next game’s chart might be more talkative.'
        ],
        salt,
        'sparse'
    );
}
