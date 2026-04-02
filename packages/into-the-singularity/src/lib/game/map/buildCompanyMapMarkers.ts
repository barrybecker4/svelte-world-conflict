import type { LocationConfig } from '$lib/game/constants/config/locations';
import { INDUSTRIES } from '$lib/game/constants';
import type { Company } from '$lib/game/types/company/interfaces';
import type { Industry, Location } from '$lib/game/types/core';

export const MAP_MARKER_R_MAX_PX = 17;
export const MAP_MARKER_R_MIN_PX = 4;

/** Emerald-500 — current player's company */
export const MAP_CURRENT_PLAYER_FILL = '#10b981';

const PLAYER_PALETTE = [
    '#ef4444',
    '#f97316',
    '#eab308',
    '#22c55e',
    '#06b6d4',
    '#3b82f6',
    '#8b5cf6',
    '#d946ef',
    '#f43f5e',
    '#84cc16'
];

const BANKRUPT_FILL = '#52525b';
const DEFAULT_STROKE = '#18181b';

export function hashFounderToPaletteIndex(founderId: string): number {
    let h = 0;
    for (let i = 0; i < founderId.length; i++) {
        h = (h * 31 + founderId.charCodeAt(i)) | 0;
    }
    return Math.abs(h) % PLAYER_PALETTE.length;
}

export function colorForFounder(founderId: string): string {
    return PLAYER_PALETTE[hashFounderToPaletteIndex(founderId)] ?? PLAYER_PALETTE[0];
}

export function resolveControllingCompany(company: Company, byId: Map<string, Company>): Company {
    const seen = new Set<string>();
    let cur: Company | undefined = company;
    while (cur?.status === 'acquired' && cur.acquiredByCompanyId && !seen.has(cur.id)) {
        seen.add(cur.id);
        cur = byId.get(cur.acquiredByCompanyId);
        if (!cur) break;
    }
    return cur ?? company;
}

/** ~0.52° ≈ 58 km at equator — keeps stacked HQ markers visibly separated */
const JITTER_BASE_SEP_DEG = 0.52;

function jitterOffsetsForLocation(
    companiesAtLocation: Company[],
    baseLat: number
): Map<string, { dLat: number; dLng: number }> {
    const sorted = [...companiesAtLocation].sort((a, b) => a.id.localeCompare(b.id));
    const n = sorted.length;
    const out = new Map<string, { dLat: number; dLng: number }>();
    const cosLat = Math.cos((baseLat * Math.PI) / 180);
    const lngScale = cosLat > 0.12 ? 1 / cosLat : 1 / 0.12;
    for (let i = 0; i < n; i++) {
        const angle = i * 2.39996322972865332;
        const rDeg = JITTER_BASE_SEP_DEG * Math.sqrt(i + 1);
        out.set(sorted[i].id, {
            dLat: rDeg * Math.sin(angle),
            dLng: rDeg * Math.cos(angle) * lngScale
        });
    }
    return out;
}

/** Solo company: label hugging the dot (~320 m at equator) */
const LABEL_RADIUS_SOLO_DEG = 0.0029;
/** Multi-HQ: ring radius grows with crowd so names fan out without huge gap */
const LABEL_RADIUS_CLUSTER_BASE_DEG = 0.0071;
const LABEL_RADIUS_CLUSTER_STEP_DEG = 0.0034;

function lngScaleForLatitude(baseLat: number): number {
    const cosLat = Math.cos((baseLat * Math.PI) / 180);
    return cosLat > 0.12 ? 1 / cosLat : 1 / 0.12;
}

function locationPhaseRad(locationKey: Location): number {
    let h = 0;
    for (let i = 0; i < locationKey.length; i++) {
        h = (h * 31 + locationKey.charCodeAt(i)) | 0;
    }
    return ((Math.abs(h) % 1000) / 1000) * 2 * Math.PI;
}

function soloLabelAngleRad(companyId: string, phase: number): number {
    let h = 0;
    for (let i = 0; i < companyId.length; i++) {
        h = (h * 37 + companyId.charCodeAt(i)) | 0;
    }
    return ((Math.abs(h) % 1000) / 1000) * 2 * Math.PI + phase * 0.35;
}

function labelLatLngRadial(
    circleLat: number,
    circleLng: number,
    baseLat: number,
    stackIndex: number,
    stackCount: number,
    companyId: string,
    locationKey: Location
): { labelLat: number; labelLng: number } {
    const lngScale = lngScaleForLatitude(baseLat);
    const n = Math.max(stackCount, 1);
    const phase = locationPhaseRad(locationKey);

    if (n === 1) {
        const angle = soloLabelAngleRad(companyId, phase);
        const rDeg = LABEL_RADIUS_SOLO_DEG;
        return {
            labelLat: circleLat + rDeg * Math.sin(angle),
            labelLng: circleLng + rDeg * Math.cos(angle) * lngScale
        };
    }

    const angle = (stackIndex / n) * 2 * Math.PI + phase;
    const rDeg =
        LABEL_RADIUS_CLUSTER_BASE_DEG + LABEL_RADIUS_CLUSTER_STEP_DEG * Math.sqrt(n - 1);
    return {
        labelLat: circleLat + rDeg * Math.sin(angle),
        labelLng: circleLng + rDeg * Math.cos(angle) * lngScale
    };
}

export interface CompanyMapMarkerModel {
    companyId: string;
    name: string;
    lat: number;
    lng: number;
    radiusPx: number;
    fillColor: string;
    fillOpacity: number;
    strokeColor: string;
    strokeWeight: number;
    dashArray: string | undefined;
    isBankrupt: boolean;
    isCurrentPlayerCompany: boolean;
    status: Company['status'];
    locationKey: Location;
    netWorth: number;
    industry: Industry;
    locationName: string;
    regulatoryFriction: number;
    costMultiplier: number;
    talentMultiplier: number;
    taxRate: number;
    revenueMultiplier: number;
    industryBonuses: { key: Industry; bonus: number }[];
    /** Index among companies at this `locationKey` (sorted by id) — used for radial label placement */
    labelStackIndex: number;
    /** Count at same location */
    labelStackCount: number;
    /** Label anchor (radially offset from circle center so names spread around the dot) */
    labelLat: number;
    labelLng: number;
}

export interface BuildCompanyMapMarkersParams {
    companies: Company[];
    locations: Record<Location, LocationConfig>;
    playerId: string | null;
    rMaxPx?: number;
    rMinPx?: number;
}

export function buildCompanyMapMarkers(params: BuildCompanyMapMarkersParams): CompanyMapMarkerModel[] {
    const { companies, locations, playerId, rMaxPx = MAP_MARKER_R_MAX_PX, rMinPx = MAP_MARKER_R_MIN_PX } =
        params;
    const byId = new Map(companies.map((c) => [c.id, c]));

    const sqrtVals = companies.map((c) => Math.sqrt(Math.max(0, c.netWorth ?? 0)));
    const sMax = sqrtVals.length ? Math.max(...sqrtVals, 0) : 0;

    const byLocation = new Map<Location, Company[]>();
    for (const c of companies) {
        const list = byLocation.get(c.location) ?? [];
        list.push(c);
        byLocation.set(c.location, list);
    }

    const jitterByCompanyId = new Map<string, { dLat: number; dLng: number }>();
    const stackIndexByCompanyId = new Map<string, number>();
    const stackCountByLocation = new Map<Location, number>();
    for (const [loc, list] of byLocation) {
        stackCountByLocation.set(loc, list.length);
        const sortedIds = [...list].sort((a, b) => a.id.localeCompare(b.id));
        sortedIds.forEach((c, idx) => stackIndexByCompanyId.set(c.id, idx));
        const cfg = locations[loc];
        if (!cfg) continue;
        const jit = jitterOffsetsForLocation(list, cfg.latitude);
        for (const [id, off] of jit) {
            jitterByCompanyId.set(id, off);
        }
    }

    return companies.map((company) => {
        const locCfg = locations[company.location];
        const baseLat = locCfg?.latitude ?? 0;
        const baseLng = locCfg?.longitude ?? 0;
        const jit = jitterByCompanyId.get(company.id) ?? { dLat: 0, dLng: 0 };
        const lat = baseLat + jit.dLat;
        const lng = baseLng + jit.dLng;

        const nw = company.netWorth ?? 0;
        const sqrtNw = Math.sqrt(Math.max(0, nw));
        const rawRadius = sMax > 0 ? (rMaxPx * sqrtNw) / sMax : rMinPx;
        const radiusPx = Math.max(rMinPx, rawRadius);

        const controlling = resolveControllingCompany(company, byId);
        const controllingFounderId = controlling.founderId;
        const ownerColor = colorForFounder(controllingFounderId);

        const isCurrentPlayerCompany = playerId != null && company.founderId === playerId;
        const isBankrupt = company.status === 'bankrupt';

        let fillColor: string;
        let fillOpacity: number;
        let strokeColor: string;
        let strokeWeight: number;
        let dashArray: string | undefined;

        if (isBankrupt) {
            fillColor = BANKRUPT_FILL;
            fillOpacity = 0.45;
            strokeColor = '#a1a1aa';
            strokeWeight = 2;
            dashArray = '5 4';
        } else if (isCurrentPlayerCompany && company.status !== 'acquired') {
            fillColor = MAP_CURRENT_PLAYER_FILL;
            fillOpacity = 0.9;
            strokeColor = '#ecfdf5';
            strokeWeight = 2;
        } else if (isCurrentPlayerCompany && company.status === 'acquired') {
            fillColor = ownerColor;
            fillOpacity = 0.88;
            strokeColor = MAP_CURRENT_PLAYER_FILL;
            strokeWeight = 4;
        } else {
            fillColor = ownerColor;
            fillOpacity = 0.85;
            strokeColor = DEFAULT_STROKE;
            strokeWeight = 1;
        }

        const bonusEntries = locCfg
            ? (Object.entries(locCfg.industryBonuses) as [Industry, number][])
                  .filter(([, b]) => b > 0)
                  .sort((a, b) => b[1] - a[1])
            : [];

        const stackIdx = stackIndexByCompanyId.get(company.id) ?? 0;
        const stackN = stackCountByLocation.get(company.location) ?? 1;
        const { labelLat, labelLng } = labelLatLngRadial(
            lat,
            lng,
            baseLat,
            stackIdx,
            stackN,
            company.id,
            company.location
        );

        return {
            companyId: company.id,
            name: company.name,
            lat,
            lng,
            radiusPx,
            fillColor,
            fillOpacity,
            strokeColor,
            strokeWeight,
            dashArray,
            isBankrupt,
            isCurrentPlayerCompany,
            status: company.status,
            locationKey: company.location,
            netWorth: nw,
            industry: company.industry,
            locationName: locCfg?.name ?? company.location,
            regulatoryFriction: locCfg?.regulatoryFriction ?? 0,
            costMultiplier: locCfg?.costMultiplier ?? 1,
            talentMultiplier: locCfg?.talentMultiplier ?? 1,
            taxRate: locCfg?.taxRate ?? 0,
            revenueMultiplier: locCfg?.revenueMultiplier ?? 1,
            industryBonuses: bonusEntries.map(([key, bonus]) => ({ key, bonus })),
            labelStackIndex: stackIdx,
            labelStackCount: stackCountByLocation.get(company.location) ?? 1,
            labelLat,
            labelLng
        };
    });
}

export function formatIndustryBonusLine(key: Industry): string {
    const label = INDUSTRIES[key]?.name ?? key;
    return label;
}
