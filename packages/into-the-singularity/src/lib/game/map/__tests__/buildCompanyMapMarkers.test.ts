import { describe, expect, it } from 'vitest';
import { LOCATIONS } from '#lib/game/constants/index.js';
import { makeCompany } from '#lib/game/company/testUtils/factories.js';
import {
    buildCompanyMapMarkers,
    colorForFounder,
    MAP_CURRENT_PLAYER_FILL,
    MAP_MARKER_R_MAX_PX,
    MAP_MARKER_R_MIN_PX,
    resolveControllingCompany
} from '../buildCompanyMapMarkers';

describe('resolveControllingCompany', () => {
    it('returns acquirer when target is acquired', () => {
        const acquirer = makeCompany({ id: 'acq', founderId: 'owner-a', status: 'active' });
        const target = makeCompany({
            id: 'tgt',
            founderId: 'owner-b',
            status: 'acquired',
            acquiredByCompanyId: 'acq'
        });
        const byId = new Map([
            ['acq', acquirer],
            ['tgt', target]
        ]);
        expect(resolveControllingCompany(target, byId).id).toBe('acq');
    });
});

describe('buildCompanyMapMarkers', () => {
    it('gives acquired company the controlling founders color', () => {
        const acquirer = makeCompany({ id: 'acq', founderId: 'founder-x', name: 'Big Co' });
        const target = makeCompany({
            id: 'tgt',
            founderId: 'founder-y',
            name: 'Small Co',
            status: 'acquired',
            acquiredByCompanyId: 'acq',
            location: 'austin',
            netWorth: 1e6
        });
        const markers = buildCompanyMapMarkers({
            companies: [acquirer, target],
            locations: LOCATIONS,
            playerId: null
        });
        const m = markers.find(x => x.companyId === 'tgt');
        expect(m).toBeDefined();
        expect(m!.fillColor).toBe(colorForFounder('founder-x'));
    });

    it('marks bankrupt companies with dashed style and muted fill', () => {
        const c = makeCompany({ id: 'b1', status: 'bankrupt', netWorth: 0 });
        const markers = buildCompanyMapMarkers({
            companies: [c],
            locations: LOCATIONS,
            playerId: null
        });
        expect(markers[0].isBankrupt).toBe(true);
        expect(markers[0].dashArray).toBeDefined();
        expect(markers[0].fillColor).not.toBe(MAP_CURRENT_PLAYER_FILL);
    });

    it('uses emerald fill for current player when active', () => {
        const c = makeCompany({ id: 'me', founderId: 'player-1', status: 'active' });
        const markers = buildCompanyMapMarkers({
            companies: [c],
            locations: LOCATIONS,
            playerId: 'player-1'
        });
        expect(markers[0].isCurrentPlayerCompany).toBe(true);
        expect(markers[0].fillColor).toBe(MAP_CURRENT_PLAYER_FILL);
    });

    it('normalizes sqrt net worth so largest maps to R_MAX', () => {
        const small = makeCompany({ id: 's', founderId: 'a', netWorth: 100, location: 'london' });
        const large = makeCompany({
            id: 'l',
            founderId: 'b',
            netWorth: 10_000,
            location: 'berlin'
        });
        const markers = buildCompanyMapMarkers({
            companies: [small, large],
            locations: LOCATIONS,
            playerId: null,
            rMaxPx: MAP_MARKER_R_MAX_PX,
            rMinPx: MAP_MARKER_R_MIN_PX
        });
        const rSmall = markers.find(x => x.companyId === 's')!.radiusPx;
        const rLarge = markers.find(x => x.companyId === 'l')!.radiusPx;
        expect(rLarge).toBe(MAP_MARKER_R_MAX_PX);
        expect(rSmall).toBeGreaterThanOrEqual(MAP_MARKER_R_MIN_PX);
        expect(rSmall).toBeLessThan(rLarge);
    });

    it('uses minimum radius when all net worth is zero', () => {
        const a = makeCompany({ id: 'a', founderId: 'x', netWorth: 0 });
        const b = makeCompany({ id: 'b', founderId: 'y', netWorth: 0 });
        const markers = buildCompanyMapMarkers({
            companies: [a, b],
            locations: LOCATIONS,
            playerId: null
        });
        expect(markers.every(m => m.radiusPx === MAP_MARKER_R_MIN_PX)).toBe(true);
    });

    it('offsets labels radially in screen px when multiple companies share a city', () => {
        const a = makeCompany({ id: 'aa', founderId: 'x', location: 'austin' });
        const b = makeCompany({ id: 'bb', founderId: 'y', location: 'austin' });
        const markers = buildCompanyMapMarkers({
            companies: [a, b],
            locations: LOCATIONS,
            playerId: null
        });
        const ma = markers.find(m => m.companyId === 'aa')!;
        const mb = markers.find(m => m.companyId === 'bb')!;
        expect(ma.labelOffsetXPx).not.toBeCloseTo(mb.labelOffsetXPx, 3);
        expect(ma.labelOffsetYPx).not.toBeCloseTo(mb.labelOffsetYPx, 3);
        expect(Math.hypot(ma.labelOffsetXPx, ma.labelOffsetYPx)).toBeGreaterThan(0);
    });

    it('spaces multi-city labels by 360°/n in screen space (n=2 → opposite offset vectors)', () => {
        const a = makeCompany({ id: 'aa', founderId: 'x', location: 'austin' });
        const b = makeCompany({ id: 'bb', founderId: 'y', location: 'austin' });
        const markers = buildCompanyMapMarkers({
            companies: [a, b],
            locations: LOCATIONS,
            playerId: null
        });
        const ma = markers.find(m => m.companyId === 'aa')!;
        const mb = markers.find(m => m.companyId === 'bb')!;
        const dot = ma.labelOffsetXPx * mb.labelOffsetXPx + ma.labelOffsetYPx * mb.labelOffsetYPx;
        expect(dot).toBeLessThan(0);
    });
});
