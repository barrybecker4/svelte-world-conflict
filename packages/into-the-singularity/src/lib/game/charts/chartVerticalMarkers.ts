import type { AggregatedDataPoint } from '#lib/game/macro/macroHistory.js';
import type { GameEvent, MacroState } from '#lib/game/types.js';
import { TECH_MILESTONES } from '#lib/game/techTree/techTreeMilestonesData.js';
import type { VerticalChartMarker } from '#lib/game/charts/chartViewTypes.js';

const COLORS = {
    blackSwanBad: '#f87171',
    blackSwanGood: '#4ade80',
    tech: '#a855f7',
    world: '#7dd3fc'
} as const;

function isLiveTrailingLabel(label: string | undefined): boolean {
    return label === 'Now' || label === 'Current';
}

function hasLiveTrailingColumn(labels: string[]): boolean {
    if (labels.length === 0) return false;
    return isLiveTrailingLabel(labels[labels.length - 1]);
}

function closestHistoryIndexByTime(chartHistoryData: AggregatedDataPoint[], eventTimeMs: number): number {
    let bestIdx = 0;
    let bestAbs = Infinity;
    for (let i = 0; i < chartHistoryData.length; i++) {
        const d = Math.abs(chartHistoryData[i].date.getTime() - eventTimeMs);
        if (d < bestAbs) {
            bestAbs = d;
            bestIdx = i;
        }
    }
    return bestIdx;
}

function shouldMapDateToTrailingLiveColumn(
    chartHistoryData: AggregatedDataPoint[],
    labels: string[],
    eventTimeMs: number
): boolean {
    if (chartHistoryData.length === 0 || labels.length === 0) return false;
    if (!hasLiveTrailingColumn(labels)) return false;
    if (chartHistoryData.length !== labels.length - 1) return false;
    const lastHist = chartHistoryData[chartHistoryData.length - 1];
    return eventTimeMs >= lastHist.date.getTime();
}

/**
 * Map a game date to category index for charts built from `chartHistoryData` + optional trailing live column.
 */
export function dateToChartXIndex(
    eventDate: Date,
    chartHistoryData: AggregatedDataPoint[],
    labels: string[],
    _chartWindowEnd: Date
): number {
    if (labels.length === 0) return 0;
    const maxIdx = labels.length - 1;
    if (chartHistoryData.length === 0) return Math.min(0, maxIdx);

    const evt = eventDate.getTime();

    if (shouldMapDateToTrailingLiveColumn(chartHistoryData, labels, evt)) {
        return maxIdx;
    }

    const bestIdx = closestHistoryIndexByTime(chartHistoryData, evt);
    return Math.min(bestIdx, maxIdx);
}

export interface BuildChartVerticalMarkersParams {
    labels: string[];
    chartHistoryData: AggregatedDataPoint[];
    chartWindowEnd: Date;
    eventLog: GameEvent[];
    macro: MacroState | null | undefined;
}

function dedupeVerticalMarkersByXIndexAndLabel(markers: VerticalChartMarker[]): VerticalChartMarker[] {
    const seen = new Set<string>();
    const out: VerticalChartMarker[] = [];
    for (const m of markers) {
        const key = `${m.xIndex}\0${m.label}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(m);
    }
    return out;
}

type EventMarkerDirective = { add: false } | { add: true; color: string; techUnlockMilestoneId?: string };

export function eventMarkerDirective(event: GameEvent): EventMarkerDirective {
    switch (event.type) {
        case 'black_swan':
            return {
                add: true,
                color: event.isGood === true ? COLORS.blackSwanGood : COLORS.blackSwanBad
            };
        case 'tech_unlock': {
            const mid = (event.data as { milestone?: string } | undefined)?.milestone;
            const techUnlockMilestoneId = typeof mid === 'string' ? mid : undefined;
            return { add: true, color: COLORS.tech, techUnlockMilestoneId };
        }
        case 'patent_discovered':
            return { add: false };
        case 'world_event':
            return { add: true, color: COLORS.world };
        case 'macro_change':
        case 'monetary_standard_change':
            return { add: false };
        default:
            return { add: false };
    }
}

function appendMarkersFromAchievedMilestones(
    markers: VerticalChartMarker[],
    params: {
        achievedMilestoneDates: Record<string, string>;
        seenMilestoneIds: Set<string>;
        windowStart: number;
        windowEnd: number;
        chartHistoryData: AggregatedDataPoint[];
        labels: string[];
        chartWindowEnd: Date;
    }
): void {
    const {
        achievedMilestoneDates,
        seenMilestoneIds,
        windowStart,
        windowEnd,
        chartHistoryData,
        labels,
        chartWindowEnd
    } = params;
    for (const [milestoneId, iso] of Object.entries(achievedMilestoneDates)) {
        if (seenMilestoneIds.has(milestoneId)) continue;
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) continue;
        const t = d.getTime();
        if (t < windowStart || t > windowEnd) continue;
        const milestone = TECH_MILESTONES.find(m => m.id === milestoneId);
        const title = milestone?.name ?? milestoneId;
        markers.push({
            xIndex: dateToChartXIndex(d, chartHistoryData, labels, chartWindowEnd),
            label: title,
            color: COLORS.tech
        });
    }
}

export function buildChartVerticalMarkers(params: BuildChartVerticalMarkersParams): VerticalChartMarker[] {
    const { labels, chartHistoryData, chartWindowEnd, eventLog, macro } = params;
    if (!labels.length || !chartHistoryData.length) return [];

    const windowStart = chartHistoryData[0].date.getTime();
    const windowEnd = chartWindowEnd.getTime();

    const markers: VerticalChartMarker[] = [];
    const seenMilestoneIds = new Set<string>();

    for (const event of eventLog) {
        const ts = event.timestamp instanceof Date ? event.timestamp : new Date(event.timestamp as string);
        if (Number.isNaN(ts.getTime())) continue;
        const t = ts.getTime();
        if (t < windowStart || t > windowEnd) continue;

        const directive = eventMarkerDirective(event);
        if (!directive.add) continue;
        if (directive.techUnlockMilestoneId !== undefined) {
            seenMilestoneIds.add(directive.techUnlockMilestoneId);
        }

        markers.push({
            xIndex: dateToChartXIndex(ts, chartHistoryData, labels, chartWindowEnd),
            label: event.title,
            color: directive.color
        });
    }

    const dates = macro?.achievedMilestoneDates;
    if (dates) {
        appendMarkersFromAchievedMilestones(markers, {
            achievedMilestoneDates: dates,
            seenMilestoneIds,
            windowStart,
            windowEnd,
            chartHistoryData,
            labels,
            chartWindowEnd
        });
    }

    return dedupeVerticalMarkersByXIndexAndLabel(markers);
}
