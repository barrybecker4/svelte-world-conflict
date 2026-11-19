import type { GameRecord, MacroHistorySnapshot } from '#lib/game/types.js';
import type { MonetaryStandard } from '#lib/game/types/core.js';
import { getMilestone } from '#lib/game/techTree/techTree.js';
import { appendWorldFateRecapLines } from './worldFateRecapLines';

export const MACRO_RECAP_MAX_LINES = 12;

export interface MacroRecapHistoryEntry {
    date: Date | string;
    indicators: Partial<MacroHistorySnapshot> | Record<string, unknown>;
}

export interface MacroRecapContext {
    macroHistory: MacroRecapHistoryEntry[];
    currentDate: Date | string;
    achievedMilestones?: string[];
    singularityReached?: boolean;
    extinctionReached?: boolean;
    endReason?: GameRecord['endReason'];
    winnerName?: string | null;
    /** From macro state or event log; used for dystopian / monetary “world fate” bullets. */
    occurredEventIds?: readonly string[];
    monetaryStandard?: MonetaryStandard;
    /** Salt for deterministic world-fate template picks (e.g. `gameId`). */
    variantSalt?: string;
}

function asNumber(v: unknown): number | undefined {
    return typeof v === 'number' && !Number.isNaN(v) ? v : undefined;
}

function parseEntryDate(d: Date | string): Date {
    if (d instanceof Date) return d;
    const t = new Date(d);
    return Number.isNaN(t.getTime()) ? new Date(0) : t;
}

function formatShortDate(d: Date): string {
    return d.toISOString().slice(0, 10);
}

function formatPct0(value: number, isFraction: boolean): string {
    const pct = isFraction ? value * 100 : value;
    return `${pct.toFixed(1)}%`;
}

function pickIndicators(entry: MacroRecapHistoryEntry): Partial<MacroHistorySnapshot> {
    const ind = entry.indicators;
    if (!ind || typeof ind !== 'object') return {};
    return ind as Partial<MacroHistorySnapshot>;
}

/**
 * Short bullet lines for post-game recap: macro span, endpoint metrics, extremes, global milestones, end outcome.
 */
export function buildMacroRecapHighlights(ctx: MacroRecapContext): string[] {
    const lines: string[] = [];
    const history = ctx.macroHistory ?? [];
    const endReason = ctx.endReason;

    if (history.length > 0) {
        const first = history[0];
        const last = history[history.length - 1];
        const d0 = parseEntryDate(first.date);
        const d1 = parseEntryDate(last.date);
        const endD = parseEntryDate(ctx.currentDate);
        lines.push(
            `Macro snapshots span ${formatShortDate(d0)} → ${formatShortDate(d1)} (ended ${formatShortDate(endD)}).`
        );

        const i0 = pickIndicators(first);
        const i1 = pickIndicators(last);
        const btc0 = asNumber(i0.bitcoinAdoption);
        const btc1 = asNumber(i1.bitcoinAdoption);
        if (btc0 !== undefined && btc1 !== undefined) {
            lines.push(`Bitcoin adoption ${formatPct0(btc0, false)} → ${formatPct0(btc1, false)}.`);
        }

        const ai0 = asNumber(i0.aiWorkforcePercentage);
        const ai1 = asNumber(i1.aiWorkforcePercentage);
        if (ai0 !== undefined && ai1 !== undefined) {
            lines.push(`AI workforce share ${formatPct0(ai0, true)} → ${formatPct0(ai1, true)}.`);
        }

        let maxInf = -Infinity;
        let maxUnemp = -Infinity;
        for (const e of history) {
            const ind = pickIndicators(e);
            const inf = asNumber(ind.inflationRate);
            const un = asNumber(ind.unemploymentRate);
            if (inf !== undefined) maxInf = Math.max(maxInf, inf);
            if (un !== undefined) maxUnemp = Math.max(maxUnemp, un);
        }
        if (maxInf > -Infinity && history.length > 1) {
            lines.push(`Peak inflation in the series: ${maxInf.toFixed(2)}%.`);
        }
        if (maxUnemp > -Infinity && history.length > 1) {
            lines.push(`Peak unemployment in the series: ${maxUnemp.toFixed(2)}%.`);
        }
    } else if (ctx.achievedMilestones?.length) {
        lines.push('No macro history samples in storage; showing milestone and outcome notes only.');
    }

    const milestoneIds = ctx.achievedMilestones ?? [];
    if (milestoneIds.length > 0) {
        const names = milestoneIds.map(id => getMilestone(id)?.name ?? id).filter(Boolean);
        const tail = names.slice(-5);
        if (tail.length > 0) {
            lines.push(`Recent global tech milestones: ${tail.join(', ')}.`);
        }
    }

    if (ctx.extinctionReached || endReason === 'humanity_wipeout') {
        lines.push('Humanity reached extinction or total systemic collapse.');
    } else if (ctx.singularityReached || endReason === 'singularity') {
        const w = ctx.winnerName?.trim();
        lines.push(w ? `Technological singularity — declared winner: ${w}.` : 'Technological singularity was reached.');
    } else if (endReason === 'end_year') {
        lines.push('Game ended at the configured end year (richest company wins).');
    } else if (endReason === 'tie') {
        lines.push('All companies ended bankrupt — no single winner.');
    } else if (endReason === 'all_humans_out') {
        lines.push('All human players left or went bankrupt.');
    }

    appendWorldFateRecapLines(lines, {
        occurredEventIds: ctx.occurredEventIds,
        monetaryStandard: ctx.monetaryStandard,
        extinctionReached: ctx.extinctionReached,
        endReason: ctx.endReason,
        variantSalt: ctx.variantSalt
    });

    return lines.slice(0, MACRO_RECAP_MAX_LINES);
}
