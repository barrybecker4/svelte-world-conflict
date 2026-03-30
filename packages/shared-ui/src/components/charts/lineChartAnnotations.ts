import type { Chart } from 'chart.js';
import type { VerticalChartMarker } from '../../types';

const DEFAULT_MARKER_WIDTH = 1;

export function assignCollisionRanks(markers: VerticalChartMarker[]): number[] {
    const counts = new Map<number, number>();
    const ranks: number[] = [];
    for (const m of markers) {
        const r = counts.get(m.xIndex) ?? 0;
        ranks.push(r);
        counts.set(m.xIndex, r + 1);
    }
    return ranks;
}

export function resolvedMarkerBorderWidth(m: VerticalChartMarker): number {
    const w = m.borderWidth;
    return typeof w === 'number' && w > 0 ? w : DEFAULT_MARKER_WIDTH;
}

/**
 * Category x-axis: base index plus fractional shift so parallel markers separate by ~borderWidth px.
 */
export function shiftedCategoryValue(chart: Chart, xIndex: number, collisionRank: number, borderWidth: number): number {
    const scale = chart.scales.x;
    const n = chart.data.labels?.length ?? 0;
    if (n <= 0) return xIndex;
    const clamped = Math.max(0, Math.min(xIndex, n - 1));
    if (collisionRank === 0) return clamped;

    let stepPx: number;
    if (clamped < n - 1) {
        stepPx = Math.abs(scale.getPixelForValue(clamped + 1) - scale.getPixelForValue(clamped));
    } else if (clamped > 0) {
        stepPx = Math.abs(scale.getPixelForValue(clamped) - scale.getPixelForValue(clamped - 1));
    } else {
        stepPx = 40;
    }
    if (!stepPx || !Number.isFinite(stepPx)) stepPx = 40;
    const frac = (collisionRank * borderWidth) / stepPx;
    const out = clamped + frac;
    return Number.isFinite(out) ? out : clamped;
}
