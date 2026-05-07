import type { Industry } from '$lib/game/types';
import type { CompanyMapMarkerModel } from '$lib/game/map/buildCompanyMapMarkers';

export type LocationAttributeId =
    | 'operating_costs'
    | 'talent_availability'
    | 'revenue'
    | 'taxation'
    | 'regulatory_friction'
    | 'ai_industry'
    | 'consumer_tech'
    | 'semiconductors'
    | 'finance'
    | 'biotech'
    | 'robotics';

interface LocationAttributeDef {
    id: LocationAttributeId;
    label: string;
    badLabel: string;
    goodLabel: string;
}

const INDUSTRY_BY_ATTR: Partial<Record<LocationAttributeId, Industry>> = {
    ai_industry: 'ai_ml',
    consumer_tech: 'consumer_tech',
    semiconductors: 'semiconductors',
    finance: 'finance',
    biotech: 'biotech',
    robotics: 'robotics'
};

export const LOCATION_ATTRIBUTES: LocationAttributeDef[] = [
    { id: 'operating_costs', label: 'Operating Costs', badLabel: 'High', goodLabel: 'Low' },
    { id: 'talent_availability', label: 'Talent Availability', badLabel: 'Low', goodLabel: 'High' },
    { id: 'revenue', label: 'Revenue', badLabel: 'Negative', goodLabel: 'Positive' },
    { id: 'taxation', label: 'Taxation', badLabel: 'High', goodLabel: 'Low' },
    { id: 'regulatory_friction', label: 'Regulatory Friction', badLabel: 'High', goodLabel: 'Low' },
    { id: 'ai_industry', label: 'AI Industry', badLabel: 'Anti', goodLabel: 'Pro' },
    { id: 'consumer_tech', label: 'Consumer Tech', badLabel: 'Anti', goodLabel: 'Pro' },
    { id: 'semiconductors', label: 'Semiconductors', badLabel: 'Anti', goodLabel: 'Pro' },
    { id: 'finance', label: 'Finance', badLabel: 'Anti', goodLabel: 'Pro' },
    { id: 'biotech', label: 'Biotech', badLabel: 'Anti', goodLabel: 'Pro' },
    { id: 'robotics', label: 'Robotics', badLabel: 'Anti', goodLabel: 'Pro' }
];

const NEUTRAL = { r: 8, g: 11, b: 18 };
const RED = { r: 239, g: 68, b: 68 };
const GREEN = { r: 34, g: 197, b: 94 };
const MIDPOINT_BAND = 0.06;

export const DONUT_PADDING_PX = 4;
const DONUT_RING_THICKNESS_PX = 8;

function clamp01(v: number): number {
    if (Number.isNaN(v)) return 0.5;
    return Math.max(0, Math.min(1, v));
}

function mixColor(
    a: { r: number; g: number; b: number },
    b: { r: number; g: number; b: number },
    t: number
): { r: number; g: number; b: number } {
    const p = clamp01(t);
    return {
        r: Math.round(a.r + (b.r - a.r) * p),
        g: Math.round(a.g + (b.g - a.g) * p),
        b: Math.round(a.b + (b.b - a.b) * p)
    };
}

function toHex(v: { r: number; g: number; b: number }): string {
    return `#${v.r.toString(16).padStart(2, '0')}${v.g.toString(16).padStart(2, '0')}${v.b.toString(16).padStart(2, '0')}`;
}

function normalizeLinear(value: number, min: number, max: number, lowerIsBetter: boolean): number {
    const t = clamp01((value - min) / (max - min));
    return lowerIsBetter ? 1 - t : t;
}

function industryBonus(marker: CompanyMapMarkerModel, industry: Industry): number {
    const hit = marker.industryBonuses.find((entry) => entry.key === industry);
    return hit?.bonus ?? 0;
}

export function getAttributeRawValue(marker: CompanyMapMarkerModel, id: LocationAttributeId): number {
    switch (id) {
        case 'operating_costs':
            return marker.costMultiplier;
        case 'talent_availability':
            return marker.talentMultiplier;
        case 'revenue':
            return marker.revenueMultiplier;
        case 'taxation':
            return marker.taxRate;
        case 'regulatory_friction':
            return marker.regulatoryFriction;
        default: {
            const industry = INDUSTRY_BY_ATTR[id];
            if (!industry) return 0;
            return industryBonus(marker, industry);
        }
    }
}

export function goodness01(marker: CompanyMapMarkerModel, id: LocationAttributeId): number {
    switch (id) {
        case 'operating_costs':
            return normalizeLinear(marker.costMultiplier, 0.7, 1.4, true);
        case 'talent_availability':
            return normalizeLinear(marker.talentMultiplier, 0.9, 1.3, false);
        case 'revenue':
            return normalizeLinear(marker.revenueMultiplier, 0.9, 1.1, false);
        case 'taxation':
            return normalizeLinear(marker.taxRate, 0, 0.35, true);
        case 'regulatory_friction':
            return normalizeLinear(marker.regulatoryFriction, 0.2, 0.8, true);
        default: {
            const industry = INDUSTRY_BY_ATTR[id];
            if (!industry) return 0.5;
            const bonus = industryBonus(marker, industry);
            return normalizeLinear(bonus, -0.2, 0.2, false);
        }
    }
}

export function colorForGoodness01(goodness: number): string {
    const t = clamp01(goodness);
    if (Math.abs(t - 0.5) <= MIDPOINT_BAND) {
        return toHex(NEUTRAL);
    }
    if (t < 0.5) {
        const localT = clamp01(t / (0.5 - MIDPOINT_BAND));
        return toHex(mixColor(RED, NEUTRAL, localT));
    }
    const localT = clamp01((t - (0.5 + MIDPOINT_BAND)) / (0.5 - MIDPOINT_BAND));
    return toHex(mixColor(NEUTRAL, GREEN, localT));
}

export function colorForAttribute(marker: CompanyMapMarkerModel, id: LocationAttributeId): string {
    return colorForGoodness01(goodness01(marker, id));
}

function arcPath(
    cx: number,
    cy: number,
    innerR: number,
    outerR: number,
    startAngle: number,
    endAngle: number
): string {
    const x0 = cx + outerR * Math.cos(startAngle);
    const y0 = cy + outerR * Math.sin(startAngle);
    const x1 = cx + outerR * Math.cos(endAngle);
    const y1 = cy + outerR * Math.sin(endAngle);
    const x2 = cx + innerR * Math.cos(endAngle);
    const y2 = cy + innerR * Math.sin(endAngle);
    const x3 = cx + innerR * Math.cos(startAngle);
    const y3 = cy + innerR * Math.sin(startAngle);
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
    return `M ${x0.toFixed(3)} ${y0.toFixed(3)} A ${outerR} ${outerR} 0 ${largeArc} 1 ${x1.toFixed(3)} ${y1.toFixed(3)} L ${x2.toFixed(3)} ${y2.toFixed(3)} A ${innerR} ${innerR} 0 ${largeArc} 0 ${x3.toFixed(3)} ${y3.toFixed(3)} Z`;
}

export function buildDonutSvg(
    marker: CompanyMapMarkerModel,
    attrs: LocationAttributeId[],
    innerRadiusOverridePx?: number
): string {
    const innerR = Math.ceil(innerRadiusOverridePx ?? marker.radiusPx + DONUT_PADDING_PX);
    const outerR = innerR + DONUT_RING_THICKNESS_PX;
    const size = outerR * 2;
    const cx = outerR;
    const cy = outerR;
    if (attrs.length === 0) return '';

    const paths: string[] = [];
    if (attrs.length === 1) {
        const color = colorForAttribute(marker, attrs[0]);
        paths.push(
            `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="${color}" stroke="#111827" stroke-width="1" data-attr="${attrs[0]}" />`
        );
        paths.push(`<circle cx="${cx}" cy="${cy}" r="${innerR}" fill="#000" />`);
    } else {
        const slices = attrs.length;
        const step = (Math.PI * 2) / slices;
        const startOffset = -Math.PI / 2;
        for (let i = 0; i < slices; i++) {
            const start = startOffset + i * step;
            const end = start + step;
            const color = colorForAttribute(marker, attrs[i]);
            paths.push(
                `<path d="${arcPath(cx, cy, innerR, outerR, start, end)}" fill="${color}" stroke="#111827" stroke-width="1" data-attr="${attrs[i]}" />`
            );
        }
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" class="map-attribute-donut-svg">${paths.join('')}</svg>`;
}

export function donutOuterRadiusPx(radiusPx: number): number {
    const innerR = Math.ceil(radiusPx + DONUT_PADDING_PX);
    return innerR + DONUT_RING_THICKNESS_PX;
}

export function donutOuterRadiusFromInnerPx(innerR: number): number {
    return Math.ceil(innerR) + DONUT_RING_THICKNESS_PX;
}

export function formatAttributeValue(marker: CompanyMapMarkerModel, id: LocationAttributeId): string {
    const raw = getAttributeRawValue(marker, id);
    if (id === 'taxation' || id === 'regulatory_friction') {
        return `${(raw * 100).toFixed(0)}%`;
    }
    if (id === 'operating_costs' || id === 'talent_availability' || id === 'revenue') {
        return `${raw.toFixed(2)}x`;
    }
    const pct = (raw * 100).toFixed(0);
    if (raw > 0) return `Pro (+${pct}%)`;
    if (raw < 0) return `Anti (${pct}%)`;
    return 'Neutral (0%)';
}
