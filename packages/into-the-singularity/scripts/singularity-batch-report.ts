/**
 * Phase 6: batch singularity-timing runs + HTML + JSON summaries.
 * Usage: npm run simulate:singularity-report -w into-the-singularity -- --help
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

import type {
    BtcTransitionReasonId,
    PathBatchStats,
    SingularityBatchLeadingCompany,
    SingularityBatchMacroCurrencyContext,
    SingularityBatchPolicyScenario
} from '../src/lib/game/simulation/singularityTimelineBatchSimulation';
import { formatBitcoinAmount } from '../src/lib/game/utils/currencyDisplay';
import { formatEmployeeCount } from '../src/lib/game/utils/companyUtils';
import { formatCompactCurrency } from '../src/lib/utils/compactNumberFormatting';
import { INDUSTRIES } from '../src/lib/game/constants/config/industries';
import {
    SINGULARITY_BATCH_POLICY_SCENARIOS,
    bitcoinTransitionGateCalendarYear,
    runSingularityFullSimulationScenario,
    runSingularityTimelineScenario,
    singularityResultCalendarYear,
    summarizePathRows
} from '../src/lib/game/simulation/singularityTimelineBatchSimulation';

const SCENARIO_PALETTE: Record<string, string> = {
    none: '#94a3b8',
    'pro-crypto': '#22d3ee',
    'anti-crypto': '#f87171',
    'fast-tech': '#4ade80',
    'slow-tech': '#fb923c',
    'fast-tech-anti-crypto': '#a78bfa',
    'fast-tech-pro-crypto': '#2dd4bf',
    'slow-tech-pro-crypto': '#fbbf24',
    'slow-tech-anti-crypto': '#f472b6'
};

function scenarioColor(id: string): string {
    return SCENARIO_PALETTE[id] ?? '#64748b';
}

type BatchEndReason = 'singularity' | 'tie' | 'humanity_wipeout' | 'last_standing' | 'end_year' | 'all_humans_out';

const END_REASON_SERIES: Array<{ key: BatchEndReason; label: string; color: string }> = [
    { key: 'singularity', label: 'Singularity', color: '#22c55e' },
    { key: 'tie', label: 'All bankrupt', color: '#ef4444' },
    { key: 'humanity_wipeout', label: 'Humanity wipeout', color: '#eab308' },
    { key: 'last_standing', label: 'Last standing', color: '#3b82f6' },
    { key: 'end_year', label: 'End year', color: '#06b6d4' },
    { key: 'all_humans_out', label: 'All humans out', color: '#a855f7' }
];

function endReasonLabel(reason: BatchEndReason): string {
    return END_REASON_SERIES.find(s => s.key === reason)?.label ?? reason;
}

function formatDurationSeconds(durationMs: number): string {
    const seconds = durationMs / 1000;
    return `${seconds.toFixed(1)} seconds`;
}

function printHelp(): void {
    console.log(`singularity-batch-report — headless timeline benchmark (singularityTimelineBatchSimulation)

Usage:
  npm run simulate:singularity-report -w into-the-singularity -- [options]

Options:
  --seeds <spec>       Inclusive seed range as "first-last" or a single seed (default: 1-32)
  --paths <csv>        Comma-separated policy scenarios (default: none,fast-tech,slow-tech). Same values as Game Settings → Policy Scenario, plus \`none\` for no preset.
  --mode <mode>        Simulation mode: full or timeline (default: full)
  --out <dir>          Output directory relative to package root (default: reports)
  --prefix <name>      File name prefix without extension (default: singularity-batch)
  --help               Show this text

Produces <prefix>-<utc-timestamp>.html and .json suitable to open locally in a browser.
Total runs = (number of seeds in --seeds) × (--paths entries); there is no separate --runs flag.`);
}

function parseSeedSpec(spec: string): number[] {
    const trimmed = spec.trim();
    const dash = trimmed.indexOf('-');
    if (dash === -1) {
        const n = Number(trimmed);
        if (!Number.isFinite(n)) throw new Error(`Invalid seed: "${spec}"`);
        return [Math.floor(n)];
    }
    const a = Number(trimmed.slice(0, dash));
    const b = Number(trimmed.slice(dash + 1));
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw new Error(`Invalid seed range: "${spec}"`);
    const lo = Math.min(Math.floor(a), Math.floor(b));
    const hi = Math.max(Math.floor(a), Math.floor(b));
    return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
}

function parseScenarios(csv: string): SingularityBatchPolicyScenario[] {
    const tokens = csv
        .split(',')
        .map(t => t.trim())
        .filter(Boolean);
    for (const t of tokens) {
        if (!SINGULARITY_BATCH_POLICY_SCENARIOS.includes(t as SingularityBatchPolicyScenario)) {
            throw new Error(`Unknown policy scenario "${t}". Allowed: ${SINGULARITY_BATCH_POLICY_SCENARIOS.join(', ')}`);
        }
    }
    return tokens as SingularityBatchPolicyScenario[];
}

function parseArgv(argv: string[]): {
    seeds: number[];
    scenarios: SingularityBatchPolicyScenario[];
    mode: 'full' | 'timeline';
    outDir: string;
    prefix: string;
} {
    let seedsSpec = '1-32';
    let scenariosCsv = 'none,fast-tech,slow-tech';
    let mode: 'full' | 'timeline' = 'full';
    let outDir = 'reports';
    let prefix = 'singularity-batch';
    for (let i = 2; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--help' || arg === '-h') {
            printHelp();
            process.exit(0);
        }
        if (arg === '--seeds') {
            seedsSpec = argv[++i] ?? '';
            continue;
        }
        if (arg === '--paths') {
            scenariosCsv = argv[++i] ?? '';
            continue;
        }
        if (arg === '--out') {
            outDir = argv[++i] ?? outDir;
            continue;
        }
        if (arg === '--mode') {
            const v = (argv[++i] ?? '').trim();
            if (v === 'full' || v === 'timeline') {
                mode = v;
            } else {
                throw new Error(`Unknown mode "${v}". Allowed: full, timeline`);
            }
            continue;
        }
        if (arg === '--prefix') {
            prefix = argv[++i] ?? prefix;
            continue;
        }
        console.warn(`Unknown argument "${arg}" (try --help)`);
    }
    return {
        seeds: parseSeedSpec(seedsSpec),
        scenarios: parseScenarios(scenariosCsv),
        mode,
        outDir,
        prefix
    };
}

function escapeHtml(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Format leader money for tooltips: native BTC on Bitcoin standard; transitional USD → BTC via spot
 * `assetPrices.bitcoin`; pure fiat stays compact USD.
 */
function formatReportMoneyUsdOrBtc(amount: number, macro: SingularityBatchMacroCurrencyContext | null | undefined): string {
    if (!macro) return formatCompactCurrency(amount);
    if (macro.monetaryStandard === 'bitcoin') {
        return formatBitcoinAmount(amount);
    }
    if (macro.monetaryStandard === 'transitional') {
        const p = macro.assetPrices?.bitcoin;
        if (p != null && p > 0 && Number.isFinite(p)) {
            return formatBitcoinAmount(amount / p);
        }
        return formatCompactCurrency(amount);
    }
    return formatCompactCurrency(amount);
}

function formatSummaryLeadingMetric(
    stats: PathBatchStats,
    btcMean: number | null | undefined,
    usdMean: number | null | undefined
): string {
    const cb = stats.runsLeadingCompanyBtcDisplayBook;
    const cf = stats.runsLeadingCompanyFiatBook;
    if (cb + cf === 0) return '–';
    if (cb >= cf && cb > 0 && btcMean != null && Number.isFinite(btcMean)) {
        return formatBitcoinAmount(btcMean);
    }
    if (cf > 0 && usdMean != null && Number.isFinite(usdMean)) {
        return formatCompactCurrency(usdMean);
    }
    if (cb > 0 && btcMean != null && Number.isFinite(btcMean)) {
        return formatBitcoinAmount(btcMean);
    }
    return '–';
}

function leadingCompanyTooltipText(
    lc: SingularityBatchLeadingCompany,
    macro: SingularityBatchMacroCurrencyContext | null | undefined
): string {
    const lines = [
        `Net worth: ${formatReportMoneyUsdOrBtc(lc.netWorth, macro)}`,
        `Valuation: ${formatReportMoneyUsdOrBtc(lc.valuation, macro)}`,
        `Cash: ${formatReportMoneyUsdOrBtc(lc.cash, macro)}`,
        `Annual revenue: ${formatReportMoneyUsdOrBtc(lc.annualRevenue, macro)}`,
        `Stock price: ${formatReportMoneyUsdOrBtc(lc.sharePrice, macro)}`,
        `Industry: ${INDUSTRIES[lc.industry]?.name ?? lc.industry}`,
        `Human employees: ${formatEmployeeCount(lc.humanEmployees)}`
    ];
    return lines.join('\n');
}

function yearHistogram(years: number[], binYears = 3): Array<{ binStart: number; count: number }> {
    if (years.length === 0) return [];
    let lo = Math.floor(Math.min(...years) / binYears) * binYears;
    let hi = Math.ceil(Math.max(...years) / binYears) * binYears;
    if (hi <= lo) hi = lo + binYears;
    const bins: Array<{ binStart: number; count: number }> = [];
    for (let start = lo; start < hi + binYears; start += binYears) {
        bins.push({ binStart: start, count: 0 });
    }
    for (const y of years) {
        const idx = Math.min(bins.length - 1, Math.max(0, Math.floor((y - lo) / binYears)));
        const bin = bins[idx];
        if (bin) bin.count++;
    }
    return bins.filter(b => b.count > 0);
}

/** Median calendar-year gap slow-tech − fast-tech when both appear with the same seeds. */
function pairedSlowMinusFastTechMedianYearDelta(
    rows: Array<{ seed: number; scenario: SingularityBatchPolicyScenario; calendarYear: number }>
): number | null {
    const fast = new Map<number, number>();
    const slow = new Map<number, number>();
    for (const r of rows) {
        if (r.scenario === 'fast-tech') fast.set(r.seed, r.calendarYear);
        if (r.scenario === 'slow-tech') slow.set(r.seed, r.calendarYear);
    }
    const deltas: number[] = [];
    for (const [seed, fy] of fast) {
        const sy = slow.get(seed);
        if (sy != null) deltas.push(sy - fy);
    }
    if (deltas.length === 0) return null;
    deltas.sort((a, b) => a - b);
    const mid = Math.floor(deltas.length / 2);
    return deltas.length % 2 === 0 ? ((deltas[mid - 1] ?? 0) + (deltas[mid] ?? 0)) / 2 : deltas[mid] ?? 0;
}

function renderHistogramBars(
    rows: Array<{ scenario: SingularityBatchPolicyScenario; calendarYear: number }>
): string {
    let html = '<div class="hist-grid">';
    for (const scenario of SINGULARITY_BATCH_POLICY_SCENARIOS) {
        const years = rows.filter(r => r.scenario === scenario).map(r => r.calendarYear);
        if (years.length === 0) continue;
        const color = scenarioColor(scenario);
        const bins = yearHistogram(years, 4);
        const maxC = Math.max(1, ...bins.map(b => b.count));
        html += `<div class="hist-card"><h3 style="color:${color}">${escapeHtml(scenario)}</h3>`;
        html += `<div class="bars">`;
        for (const b of bins) {
            const pct = (b.count / maxC) * 100;
            const label = `${b.binStart}–${b.binStart + 4}`;
            html += `<div class="bar-row"><span class="bar-label">${escapeHtml(label)}</span>`;
            html += `<div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%;background:${color}"></div></div>`;
            html += `<span class="bar-count">${b.count}</span></div>`;
        }
        html += `</div></div>`;
    }
    html += '</div>';
    return html;
}

function statsSummaryTable(stats: PathBatchStats[]): string {
    if (stats.length === 0) {
        return '<p class="sub">No scenario aggregates.</p>';
    }
    const sorted = [...stats].sort((a, b) => a.medianCalendarYear - b.medianCalendarYear);
    const thead = `<thead><tr>
<th scope="col">Scenario</th>
<th scope="col" class="num">Runs</th>
<th scope="col" class="num">Median year</th>
<th scope="col" class="num">Med. days (singularity)</th>
<th scope="col" class="num">BTC med. year</th>
<th scope="col" class="num">BTC med. days</th>
<th scope="col" class="num">BTC gate (runs)</th>
<th scope="col" class="num">BTC crisis (runs)</th>
<th scope="col" class="num">BTC gradual (runs)</th>
<th scope="col" class="num">Min year</th>
<th scope="col" class="num">Max year</th>
<th scope="col" class="num">Avg leader net worth</th>
<th scope="col" class="num">Avg leader valuation</th>
<th scope="col" class="num">Avg leader cash</th>
</tr></thead>`;
    const tbody = sorted
        .map(s => {
            const col = scenarioColor(s.scenario);
            const btcYear =
                s.medianBitcoinTransitionGateYear != null
                    ? singularityCalendarYearFmt(s.medianBitcoinTransitionGateYear)
                    : '–';
            const btcDays =
                s.medianBitcoinTransitionGateDays != null
                    ? String(Math.round(s.medianBitcoinTransitionGateDays))
                    : '–';
            const nw = formatSummaryLeadingMetric(s, s.avgLeadingNetWorthBtc, s.avgLeadingNetWorthUsd);
            const val = formatSummaryLeadingMetric(s, s.avgLeadingValuationBtc, s.avgLeadingValuationUsd);
            const cash = formatSummaryLeadingMetric(s, s.avgLeadingCashBtc, s.avgLeadingCashUsd);
            return `<tr>
<td class="scenario-cell" style="border-left:3px solid ${col}">${escapeHtml(s.scenario)}</td>
<td class="num">${s.n}</td>
<td class="num">${singularityCalendarYearFmt(s.medianCalendarYear)}</td>
<td class="num">${Math.round(s.medianDays)}</td>
<td class="num">${btcYear}</td>
<td class="num">${btcDays}</td>
<td class="num">${s.runsWithBitcoinTransitionGate}/${s.n}</td>
<td class="num">${s.runsWithBtcEmergencyPath}${s.emergencyShareOfGateRuns == null ? '' : ` (${(s.emergencyShareOfGateRuns * 100).toFixed(1)}%)`}</td>
<td class="num">${s.runsWithBtcGradualPath}${s.gradualShareOfGateRuns == null ? '' : ` (${(s.gradualShareOfGateRuns * 100).toFixed(1)}%)`}</td>
<td class="num">${singularityCalendarYearFmt(s.minYear)}</td>
<td class="num">${singularityCalendarYearFmt(s.maxYear)}</td>
<td class="num">${nw}</td>
<td class="num">${val}</td>
<td class="num">${cash}</td>
</tr>`;
        })
        .join('\n');
    return `<div class="table-wrap summary-table-wrap"><table class="summary-table">${thead}<tbody>\n${tbody}\n</tbody></table></div>`;
}

const BTC_REASON_LABELS: Record<BtcTransitionReasonId, string> = {
    sovereign_debt_crisis_low_confidence: 'Sovereign debt crisis + weak confidence',
    fiat_confidence_collapse: 'Fiat confidence collapse',
    extreme_cumulative_inflation: 'Extreme cumulative inflation',
    debt_overhang_with_weak_fiat: 'Debt overhang + weak confidence',
    inflation_spike_with_weak_fiat: 'Inflation spike + weak confidence'
};

function formatBtcTransitionReasonForRun(run: {
    btcEmergencyPath: boolean | null;
    btcTransitionReasons: BtcTransitionReasonId[];
}): string {
    if (run.btcEmergencyPath == null) return 'N/A';
    if (!run.btcEmergencyPath) return 'Gradual transition path';
    if (run.btcTransitionReasons.length === 0) return 'Crisis transition path';
    return run.btcTransitionReasons.map(reasonId => BTC_REASON_LABELS[reasonId]).join(', ');
}

function renderBtcPathDiagnostics(stats: PathBatchStats[]): string {
    if (stats.length === 0) return '<p class="sub">No BTC path diagnostics.</p>';
    const totals = {
        gate: 0,
        crisis: 0,
        gradual: 0
    };
    const reasonTotals: Record<BtcTransitionReasonId, number> = {
        sovereign_debt_crisis_low_confidence: 0,
        fiat_confidence_collapse: 0,
        extreme_cumulative_inflation: 0,
        debt_overhang_with_weak_fiat: 0,
        inflation_spike_with_weak_fiat: 0
    };
    for (const s of stats) {
        totals.gate += s.runsWithBitcoinTransitionGate;
        totals.crisis += s.runsWithBtcEmergencyPath;
        totals.gradual += s.runsWithBtcGradualPath;
        for (const reasonId of Object.keys(reasonTotals) as BtcTransitionReasonId[]) {
            reasonTotals[reasonId] += s.btcCrisisReasonCounts[reasonId] ?? 0;
        }
    }
    const reasonRows = (Object.keys(reasonTotals) as BtcTransitionReasonId[])
        .sort((a, b) => reasonTotals[b] - reasonTotals[a])
        .map(
            reasonId =>
                `<tr><td>${escapeHtml(BTC_REASON_LABELS[reasonId])}</td><td class="num">${reasonTotals[reasonId]}</td></tr>`
        )
        .join('\n');
    const crisisShare = totals.gate > 0 ? ((totals.crisis / totals.gate) * 100).toFixed(1) : '0.0';
    const gradualShare = totals.gate > 0 ? ((totals.gradual / totals.gate) * 100).toFixed(1) : '0.0';
    return `
    <p class="sub">Gate-hit runs: <strong>${totals.gate}</strong> · Crisis path: <strong>${totals.crisis}</strong> (${crisisShare}%) · Gradual path: <strong>${totals.gradual}</strong> (${gradualShare}%)</p>
    <div class="table-wrap summary-table-wrap"><table class="summary-table">
      <thead><tr><th scope="col">Crisis trigger reason</th><th scope="col" class="num">Count</th></tr></thead>
      <tbody>${reasonRows}</tbody>
    </table></div>`;
}

function singularityCalendarYearFmt(y: number): string {
    if (!Number.isFinite(y)) return '–';
    return y.toLocaleString(undefined, {
        useGrouping: false,
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    });
}

function renderEndReasonByScenarioSvg(
    rows: Array<{ scenario: SingularityBatchPolicyScenario; endReason: BatchEndReason }>
): string {
    const scenarios = SINGULARITY_BATCH_POLICY_SCENARIOS.filter(s => rows.some(r => r.scenario === s));
    if (scenarios.length === 0) return '';
    const countsByScenario = new Map<SingularityBatchPolicyScenario, Record<BatchEndReason, number>>();
    for (const scenario of scenarios) {
        countsByScenario.set(scenario, {
            singularity: 0,
            tie: 0,
            humanity_wipeout: 0,
            last_standing: 0,
            end_year: 0,
            all_humans_out: 0
        });
    }
    for (const row of rows) {
        const bucket = countsByScenario.get(row.scenario);
        if (!bucket) continue;
        bucket[row.endReason] += 1;
    }
    const totals = scenarios.map(s => {
        const bucket = countsByScenario.get(s);
        return bucket ? Object.values(bucket).reduce((a, b) => a + b, 0) : 0;
    });
    const maxTotal = Math.max(1, ...totals);
    const w = 980;
    const h = 360;
    const plotTop = 20;
    const plotBottom = h - 136;
    const plotHeight = plotBottom - plotTop;
    const xStart = 56;
    const xEnd = w - 28;
    const chartWidth = xEnd - xStart;
    const slot = chartWidth / Math.max(1, scenarios.length);
    const barWidth = Math.min(52, Math.max(20, slot * 0.6));
    const xLabelY = plotBottom + 18;
    const yTicks = 4;
    const yGuides = Array.from({ length: yTicks + 1 }, (_, i) => {
        const value = (maxTotal / yTicks) * i;
        const y = plotBottom - (value / maxTotal) * plotHeight;
        return `<g><line x1="${xStart}" y1="${y}" x2="${xEnd}" y2="${y}" stroke="#243041"/><text x="${xStart - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="#94a3b8">${Math.round(value)}</text></g>`;
    }).join('');

    const bars = scenarios
        .map((scenario, i) => {
            const counts = countsByScenario.get(scenario);
            if (!counts) return '';
            const cx = xStart + slot * i + slot / 2;
            let stackY = plotBottom;
            const segments = END_REASON_SERIES.map(series => {
                const count = counts[series.key];
                if (count <= 0) return '';
                const segH = (count / maxTotal) * plotHeight;
                const y = stackY - segH;
                stackY = y;
                return `<rect x="${cx - barWidth / 2}" y="${y}" width="${barWidth}" height="${Math.max(segH, 1)}" fill="${series.color}"><title>${escapeHtml(series.label)}: ${count}</title></rect>`;
            }).join('');
            return `<g>${segments}<text x="${cx}" y="${xLabelY}" text-anchor="end" font-size="10" fill="#94a3b8" transform="rotate(-24 ${cx} ${xLabelY})">${escapeHtml(scenario)}</text></g>`;
        })
        .join('');

    const legend = END_REASON_SERIES.map((series, i) => {
        const lx = 56 + (i % 3) * 280;
        const ly = h - 44 + Math.floor(i / 3) * 18;
        return `<g><rect x="${lx}" y="${ly - 9}" width="12" height="12" fill="${series.color}" rx="2"/><text x="${lx + 18}" y="${ly + 1}" font-size="11" fill="#cbd5e1">${escapeHtml(series.label)}</text></g>`;
    }).join('');

    return `<svg class="median-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Games ended by reason by policy scenario">
      <title>Games ended by reason by policy scenario</title>
      ${yGuides}
      <line x1="${xStart}" y1="${plotBottom}" x2="${xEnd}" y2="${plotBottom}" stroke="#374151"/>
      ${bars}
      ${legend}
    </svg>`;
}

function renderHtml(payload: ReportPayload): string {
    const { meta, rows, byScenarioStats, pairedSlowMinusFastTechMedianYearDelta: paired } = payload;
    let medianCompareSvg = '';
    const sortedStats = [...Object.values(byScenarioStats)].sort(
        (a, b) => a.medianCalendarYear - b.medianCalendarYear
    );
    if (sortedStats.length > 0) {
        const minY = Math.min(...sortedStats.map(s => s.medianCalendarYear));
        const maxY = Math.max(...sortedStats.map(s => s.medianCalendarYear));
        const pad = Math.max(1, (maxY - minY) * 0.12 + 2);
        const lo = minY - pad;
        const hi = maxY + pad;
        const span = Math.max(hi - lo, 0.001);
        const w = 980;
        const h = 180;
        const plotTop = 12;
        const plotBottom = h - 66;
        const plotH = plotBottom - plotTop;
        const barW = Math.min(64, Math.floor((w - 80) / Math.max(sortedStats.length, 1)) - 6);
        const slot = sortedStats.length > 1 ? (w - 80) / Math.max(sortedStats.length - 1, 1) : 0;
        const xLabelY = plotBottom + 18;
        medianCompareSvg = `<svg class="median-svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="Median singularity calendar year by policy scenario">
        <title>Median singularity year by policy scenario</title>
        <line x1="40" y1="${plotBottom}" x2="${w - 40}" y2="${plotBottom}" stroke="#374151"/>
        ${sortedStats
            .map((s, i) => {
                const mx = sortedStats.length === 1 ? w / 2 : 56 + slot * i;
                const vy = plotTop + plotH - ((s.medianCalendarYear - lo) / span) * plotH;
                const rectH = plotBottom - vy;
                const col = scenarioColor(s.scenario);
                return `<g>
          <rect x="${mx - barW / 2}" y="${vy}" width="${barW}" height="${rectH}" fill="${col}" rx="4"/>
          <text x="${mx}" y="${Math.max(plotTop + 12, vy - 6)}" text-anchor="middle" font-size="11" fill="#e2e8f0">${singularityCalendarYearFmt(s.medianCalendarYear)}</text>
          <text x="${mx}" y="${xLabelY}" text-anchor="end" font-size="10" fill="#94a3b8" transform="rotate(-24 ${mx} ${xLabelY})">${escapeHtml(s.scenario)}</text>
        </g>`;
            })
            .join('')}
      </svg>`;
    }

    const tableRows = rows
        .map(r => {
            const btcY = r.bitcoinTransitionGateYear;
            const btcD = r.bitcoinTransitionGateDays;
            const btcCells =
                btcY != null && btcD != null
                    ? `<td>${Math.round(btcD)}</td><td>${singularityCalendarYearFmt(btcY)}</td>`
                    : `<td>–</td><td>–</td>`;
            const col = scenarioColor(r.scenario);
            const btcEmergencyPathText =
                r.btcEmergencyPath == null ? 'N/A' : r.btcEmergencyPath ? 'true' : 'false';
            const lc = r.leadingCompany;
            const macro = r.macroCurrency;
            const leadCell =
                lc != null
                    ? `<td><span class="has-tip" title="${escapeHtml(leadingCompanyTooltipText(lc, macro))}">${escapeHtml(lc.name)}</span></td>`
                    : `<td>–</td>`;
            return `<tr><td>${r.seed}</td><td style="color:${col}">${escapeHtml(r.scenario)}</td>${leadCell}<td>${Math.round(r.singularityDays)}</td><td>${singularityCalendarYearFmt(r.calendarYear)}</td>${btcCells}<td>${escapeHtml(endReasonLabel(r.endReason))}</td><td>${btcEmergencyPathText}</td><td>${escapeHtml(r.btcTransitionReason)}</td></tr>`;
        })
        .join('\n');

    const pairedLine =
        paired != null
            ? `<p class="lead"><strong>Paired fast-tech vs slow-tech</strong> (same seeds): median calendar-year gap (slow − fast) = <span class="accent">${paired.toFixed(2)} y</span></p>`
            : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>Singularity timeline batch — ${escapeHtml(meta.prefix)}</title>
  <style>
    :root {
      --bg: #0f1218;
      --surface: #171b24;
      --text: #e8eaef;
      --muted: #9aa3b2;
      --accent: #7cb7ff;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      background: linear-gradient(165deg, #0b0e14 0%, var(--bg) 40%, #121620 100%);
      color: var(--text);
      line-height: 1.5;
      min-height: 100vh;
    }
    .wrap { max-width: 1280px; margin: 0 auto; padding: 2rem 1.25rem 4rem; }
    header.hero {
      border: 1px solid #2a3142;
      border-radius: 14px;
      padding: 1.5rem 1.75rem;
      background: var(--surface);
      box-shadow: 0 12px 40px rgba(0,0,0,.35);
    }
    h1 { margin: 0 0 0.35rem; font-size: 1.55rem; font-weight: 650; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 0.95rem; }
    .lead { margin-top: 1rem; color: var(--muted); }
    .accent { color: var(--accent); font-weight: 600; }
    .summary-table-wrap { margin: 0; }
    .summary-table { min-width: 1120px; }
    .has-tip { cursor: help; border-bottom: 1px dotted #64748b; }
    .summary-table th.num,
    .summary-table td.num { text-align: right; font-variant-numeric: tabular-nums; }
    .summary-table .scenario-cell { font-weight: 600; white-space: nowrap; }
    section { margin-top: 2.5rem; }
    section h2 { font-size: 1.1rem; font-weight: 600; margin-bottom: 0.75rem; color: #cbd5e1; }
    .median-svg { width: 100%; max-width: 980px; height: auto; background: #121620; border-radius: 10px; border: 1px solid #2a3142; }
    .hist-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 1rem; }
    .hist-card { background: var(--surface); border-radius: 12px; padding: 1rem; border: 1px solid #2a3142; }
    .hist-card h3 { margin: 0 0 0.75rem; font-size: 0.95rem; }
    .bar-row { display: grid; grid-template-columns: 72px 1fr 28px; align-items: center; gap: 0.5rem; font-size: 0.8rem; margin-bottom: 0.35rem; }
    .bar-label { color: var(--muted); font-variant-numeric: tabular-nums; }
    .bar-track { height: 10px; background: #222836; border-radius: 5px; overflow: hidden; }
    .bar-fill { height: 100%; border-radius: 5px; min-width: 2px; transition: width 0.3s ease; }
    .bar-count { text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
    .table-wrap { overflow-x: auto; border-radius: 10px; border: 1px solid #2a3142; }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th, td { padding: 0.45rem 0.65rem; text-align: left; border-bottom: 1px solid #252a38; }
    th { background: #1a1f2b; color: #94a3b8; font-weight: 600; position: sticky; top: 0; }
    .sortable-table th { cursor: pointer; user-select: none; }
    .sortable-table th .sort-indicator { margin-left: 0.25rem; color: #64748b; font-size: 0.8em; }
    .sortable-table th[data-sort-dir="asc"] .sort-indicator,
    .sortable-table th[data-sort-dir="desc"] .sort-indicator { color: #cbd5e1; }
    tr:hover td { background: #1c2230; }
    footer { margin-top: 3rem; font-size: 0.8rem; color: var(--muted); }
    code { background: #1a1f2b; padding: 0.12rem 0.35rem; border-radius: 4px; font-size: 0.85em; }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <h1>Singularity timeline batch report</h1>
      <p class="sub">Generated <time datetime="${escapeHtml(meta.generatedAt)}">${escapeHtml(meta.generatedAt)}</time> · duration: ${formatDurationSeconds(meta.durationMs)} · ${meta.totalRuns} runs</p>
      <p class="sub">Seeds <code>${escapeHtml(meta.seedsDescription)}</code> · policy scenarios <code>${escapeHtml(meta.scenarios.join(', '))}</code></p>
      ${pairedLine}
      <p class="lead">Matches <strong>Game Settings → Policy Scenario</strong> (plus <code>none</code> = no preset, same as empty dropdown). Policies resolve at milestones via <code>getPolicyScenarioResolution</code>. Day counts keep the singularity balance offset. <strong>BTC transition gate</strong> is the first day <code>wouldTransitionToBitcoin(macro)</code> holds; not the full <code>bitcoin_standard</code> chain.</p>
    </header>
    <section>
      <h2>Summary by scenario</h2>
      ${statsSummaryTable(Object.values(byScenarioStats))}
    </section>
    <section>
      <h2>BTC path diagnostics</h2>
      ${renderBtcPathDiagnostics(Object.values(byScenarioStats))}
    </section>
    <section>
      <h2>Median year by scenario</h2>
      ${medianCompareSvg || '<p class="sub">Not enough scenario data for chart.</p>'}
    </section>
    <section>
      <h2>Game End Reason by scenario</h2>
      ${renderEndReasonByScenarioSvg(rows) || '<p class="sub">Not enough scenario data for chart.</p>'}
    </section>
    <section>
      <h2>Distribution (calendar year, 4y bins)</h2>
      ${renderHistogramBars(rows)}
    </section>
    <section>
      <h2>Raw runs</h2>
      <div class="table-wrap">
        <table class="sortable-table" id="raw-runs-table">
          <thead><tr><th>Seed<span class="sort-indicator">↕</span></th><th>Scenario<span class="sort-indicator">↕</span></th><th>Leading company<span class="sort-indicator">↕</span></th><th>Days to singularity<span class="sort-indicator">↕</span></th><th>Year (singularity)<span class="sort-indicator">↕</span></th><th>Days to BTC gate<span class="sort-indicator">↕</span></th><th>Year (BTC gate)<span class="sort-indicator">↕</span></th><th>End reason<span class="sort-indicator">↕</span></th><th>BTC Emergency path<span class="sort-indicator">↕</span></th><th>BTC Transition reason<span class="sort-indicator">↕</span></th></tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
    </section>
    <footer>
      Open the companion <code>.json</code> for machine-readable stats. Example: <code>npm run simulate:singularity-report -w into-the-singularity -- --seeds 1-16 --paths none,fast-tech,slow-tech</code>
    </footer>
  </div>
  <script>
    (() => {
      const table = document.getElementById('raw-runs-table');
      if (!table) return;
      const thead = table.tHead;
      const tbody = table.tBodies[0];
      if (!thead || !tbody) return;
      const headers = Array.from(thead.rows[0].cells);
      let activeIndex = -1;
      let activeDir = 'asc';

      const parseValue = (text) => {
        const trimmed = text.trim();
        if (trimmed === '–' || trimmed === '-') return { kind: 'null', value: Number.POSITIVE_INFINITY };
        if (trimmed === 'true') return { kind: 'bool', value: 1 };
        if (trimmed === 'false') return { kind: 'bool', value: 0 };
        const n = Number(trimmed);
        if (Number.isFinite(n)) return { kind: 'number', value: n };
        return { kind: 'text', value: trimmed.toLowerCase() };
      };

      const compareCellText = (aText, bText, dir) => {
        const a = parseValue(aText);
        const b = parseValue(bText);
        if (a.kind === 'null' && b.kind !== 'null') return 1;
        if (b.kind === 'null' && a.kind !== 'null') return -1;
        if ((a.kind === 'number' || a.kind === 'bool') && (b.kind === 'number' || b.kind === 'bool')) {
          return dir === 'asc' ? a.value - b.value : b.value - a.value;
        }
        const aStr = String(a.value);
        const bStr = String(b.value);
        const cmp = aStr.localeCompare(bStr, undefined, { numeric: true, sensitivity: 'base' });
        return dir === 'asc' ? cmp : -cmp;
      };

      const resetHeaders = () => {
        for (const th of headers) {
          th.removeAttribute('data-sort-dir');
          const indicator = th.querySelector('.sort-indicator');
          if (indicator) indicator.textContent = '↕';
        }
      };

      headers.forEach((th, colIdx) => {
        th.addEventListener('click', () => {
          const dir = activeIndex === colIdx && activeDir === 'asc' ? 'desc' : 'asc';
          activeIndex = colIdx;
          activeDir = dir;
          const rows = Array.from(tbody.rows);
          rows.sort((ra, rb) => compareCellText(ra.cells[colIdx]?.textContent ?? '', rb.cells[colIdx]?.textContent ?? '', dir));
          rows.forEach(r => tbody.appendChild(r));
          resetHeaders();
          th.setAttribute('data-sort-dir', dir);
          const indicator = th.querySelector('.sort-indicator');
          if (indicator) indicator.textContent = dir === 'asc' ? '↑' : '↓';
        });
      });
    })();
  </script>
</body>
</html>`;
}

type ReportPayload = {
    meta: {
        generatedAt: string;
        durationMs: number;
        totalRuns: number;
        seedsDescription: string;
        scenarios: SingularityBatchPolicyScenario[];
        mode: 'full' | 'timeline';
        prefix: string;
        jsonFile: string;
    };
    rows: Array<{
        seed: number;
        scenario: SingularityBatchPolicyScenario;
        singularityDays: number;
        calendarYear: number;
        bitcoinTransitionGateDays: number | null;
        bitcoinTransitionGateYear: number | null;
        endReason: BatchEndReason;
        btcEmergencyPath: boolean | null;
        btcTransitionReasons: BtcTransitionReasonId[];
        btcTransitionReason: string;
        leadingCompany: SingularityBatchLeadingCompany | null;
        macroCurrency: SingularityBatchMacroCurrencyContext | null;
    }>;
    byScenarioStats: Record<string, PathBatchStats>;
    pairedSlowMinusFastTechMedianYearDelta: number | null;
};

function buildReport(
    seeds: number[],
    scenarios: SingularityBatchPolicyScenario[],
    mode: 'full' | 'timeline',
    prefix: string,
    jsonBase: string
): ReportPayload {
    const rows: ReportPayload['rows'] = [];
    const totalRuns = seeds.length * scenarios.length;
    const startedAt = Date.now();
    let completedRuns = 0;
    let lastProgressAt = startedAt;
    console.log(`Starting singularity batch: ${totalRuns} runs (${seeds.length} seeds × ${scenarios.length} scenarios)`);
    for (const seed of seeds) {
        for (const scenario of scenarios) {
            const run =
                mode === 'timeline'
                    ? runSingularityTimelineScenario(seed, scenario)
                    : runSingularityFullSimulationScenario(seed, scenario);
            const calendarYear = singularityResultCalendarYear(run);
            rows.push({
                seed,
                scenario,
                singularityDays: run.singularityDays,
                calendarYear,
                bitcoinTransitionGateDays: run.bitcoinTransitionGateDays,
                bitcoinTransitionGateYear: bitcoinTransitionGateCalendarYear(run.bitcoinTransitionGateDays),
                endReason: run.endReason,
                btcEmergencyPath: run.btcEmergencyPath,
                btcTransitionReasons: run.btcTransitionReasons,
                btcTransitionReason: formatBtcTransitionReasonForRun(run),
                leadingCompany: run.leadingCompany ?? null,
                macroCurrency: run.macroCurrency ?? null
            });
            completedRuns++;
            const now = Date.now();
            const shouldReport = completedRuns === totalRuns || now - lastProgressAt >= 5000;
            if (shouldReport) {
                const elapsedMs = now - startedAt;
                const avgMsPerRun = completedRuns > 0 ? elapsedMs / completedRuns : 0;
                const remainingRuns = totalRuns - completedRuns;
                const etaMs = remainingRuns * avgMsPerRun;
                const pct = totalRuns > 0 ? (completedRuns / totalRuns) * 100 : 100;
                console.log(
                    `[progress] ${completedRuns}/${totalRuns} (${pct.toFixed(1)}%) · elapsed ${formatDurationSeconds(elapsedMs)} · ETA ${formatDurationSeconds(etaMs)}`
                );
                lastProgressAt = now;
            }
        }
    }
    const summaryMap = summarizePathRows(rows);
    const byScenarioStats: Record<string, PathBatchStats> = {};
    for (const [k, v] of summaryMap) {
        byScenarioStats[k] = v;
    }
    const seedsDescription = seeds.length > 1 ? `${seeds[0]}-${seeds[seeds.length - 1]}` : String(seeds[0] ?? '');
    return {
        meta: {
            generatedAt: new Date().toISOString(),
            durationMs: 0,
            totalRuns: rows.length,
            seedsDescription,
            scenarios,
            mode,
            prefix,
            jsonFile: jsonBase
        },
        rows,
        byScenarioStats,
        pairedSlowMinusFastTechMedianYearDelta: pairedSlowMinusFastTechMedianYearDelta(rows)
    };
}

async function main(): Promise<void> {
    const args = parseArgv(process.argv);
    const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const outDirAbs = path.join(pkgRoot, args.outDir);
    fs.mkdirSync(outDirAbs, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const base = `${args.prefix}-${stamp}`;
    const htmlPath = path.join(outDirAbs, `${base}.html`);
    const jsonPath = path.join(outDirAbs, `${base}.json`);

    const t0 = performance.now();
    const payload = buildReport(args.seeds, args.scenarios, args.mode, args.prefix, `${base}.json`);
    payload.meta.durationMs = Math.round(performance.now() - t0);

    const jsonOut = {
        ...payload,
        package: 'into-the-singularity',
        simulation: 'singularityTimelineBatchSimulation'
    };
    fs.writeFileSync(jsonPath, JSON.stringify(jsonOut, null, 2), 'utf8');
    fs.writeFileSync(htmlPath, renderHtml(payload), 'utf8');

    console.log(`Wrote ${path.relative(pkgRoot, htmlPath)}`);
    console.log(`Wrote ${path.relative(pkgRoot, jsonPath)}`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
