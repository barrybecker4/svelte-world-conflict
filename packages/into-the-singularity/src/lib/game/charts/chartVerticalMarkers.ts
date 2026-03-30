import type { AggregatedDataPoint } from '$lib/game/macro/macroHistory';
import type { GameEvent, MacroState } from '$lib/game/types';
import { TECH_MILESTONES } from '$lib/game/techTree/techTreeMilestonesData';
import type { VerticalChartMarker } from 'shared-ui';

const COLORS = {
    blackSwanBad: '#f87171',
    blackSwanGood: '#4ade80',
    tech: '#a855f7',
    world: '#7dd3fc'
} as const;

function isLiveTrailingLabel(label: string | undefined): boolean {
    return label === 'Now' || label === 'Current';
}

/**
 * Map a game date to category index for charts built from `chartHistoryData` + optional trailing live column.
 */
export function dateToChartXIndex(
    eventDate: Date,
    chartHistoryData: AggregatedDataPoint[],
    labels: string[],
    chartWindowEnd: Date
): number {
    if (labels.length === 0) return 0;
    const maxIdx = labels.length - 1;
    if (chartHistoryData.length === 0) return Math.min(0, maxIdx);

    const lastLabel = labels[maxIdx];
    const hasLiveColumn = isLiveTrailingLabel(lastLabel);
    const lastHist = chartHistoryData[chartHistoryData.length - 1];
    const evt = eventDate.getTime();

    if (hasLiveColumn && chartHistoryData.length === labels.length - 1 && evt >= lastHist.date.getTime()) {
        return maxIdx;
    }

    let bestIdx = 0;
    let bestAbs = Infinity;
    for (let i = 0; i < chartHistoryData.length; i++) {
        const d = Math.abs(chartHistoryData[i].date.getTime() - evt);
        if (d < bestAbs) {
            bestAbs = d;
            bestIdx = i;
        }
    }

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

        let color: string | null = null;
        switch (event.type) {
            case 'black_swan':
                color = event.isGood === true ? COLORS.blackSwanGood : COLORS.blackSwanBad;
                break;
            case 'tech_unlock':
            case 'patent_discovered':
                color = COLORS.tech;
                if (event.type === 'tech_unlock') {
                    const mid = (event.data as { milestone?: string } | undefined)?.milestone;
                    if (typeof mid === 'string') seenMilestoneIds.add(mid);
                }
                break;
            case 'world_event':
                color = COLORS.world;
                break;
            case 'macro_change':
            case 'monetary_standard_change':
                continue;
            default:
                continue;
        }

        markers.push({
            xIndex: dateToChartXIndex(ts, chartHistoryData, labels, chartWindowEnd),
            label: event.title,
            color
        });
    }

    const dates = macro?.achievedMilestoneDates;
    if (dates) {
        for (const [milestoneId, iso] of Object.entries(dates)) {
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

    return dedupeVerticalMarkersByXIndexAndLabel(markers);
}
