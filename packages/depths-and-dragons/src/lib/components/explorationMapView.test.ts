import { describe, expect, it } from 'vitest';
import {
    buildLocationLabels,
    buildOccupantsByLocation,
    spreadPlayerMarkersByLocation
} from './explorationMapView';

describe('buildLocationLabels', () => {
    it('returns a map of location id to label', () => {
        const labels = buildLocationLabels([
            { id: 'a', label: 'Atrium', x: 0, y: 0 },
            { id: 'b', label: 'Bridge', x: 1, y: 0 }
        ]);
        expect(labels.get('a')).toBe('Atrium');
        expect(labels.get('b')).toBe('Bridge');
        expect(labels.size).toBe(2);
    });

    it('returns an empty map when no locations', () => {
        expect(buildLocationLabels([]).size).toBe(0);
    });
});

describe('buildOccupantsByLocation', () => {
    it('groups names by locationId', () => {
        const byLoc = buildOccupantsByLocation([
            { slot: 0, locationId: 'a', name: 'Aldric', color: '#fff' },
            { slot: 1, locationId: 'a', name: 'Brienne', color: '#fff' },
            { slot: 2, locationId: 'b', name: 'Caro', color: '#fff' }
        ]);
        expect(byLoc.get('a')).toEqual(['Aldric', 'Brienne']);
        expect(byLoc.get('b')).toEqual(['Caro']);
    });

    it('preserves order from the input', () => {
        const byLoc = buildOccupantsByLocation([
            { slot: 1, locationId: 'a', name: 'Second', color: '#fff' },
            { slot: 0, locationId: 'a', name: 'First', color: '#fff' }
        ]);
        expect(byLoc.get('a')).toEqual(['Second', 'First']);
    });
});

describe('spreadPlayerMarkersByLocation', () => {
    it('does not shift solitary markers', () => {
        const out = spreadPlayerMarkersByLocation(
            [{ slot: 0, x: 10, y: 5, name: 'Aldric', color: '#fff', isSelf: true }],
            [{ slot: 0, locationId: 'a', name: 'Aldric', color: '#fff' }]
        );
        expect(out).toEqual([
            { slot: 0, x: 10, y: 5, name: 'Aldric', color: '#fff', isSelf: true }
        ]);
    });

    it('spreads two markers symmetrically around their original x', () => {
        const out = spreadPlayerMarkersByLocation(
            [
                { slot: 0, x: 10, y: 5, name: 'A', color: '#fff', isSelf: true },
                { slot: 1, x: 10, y: 5, name: 'B', color: '#fff', isSelf: false }
            ],
            [
                { slot: 0, locationId: 'a', name: 'A', color: '#fff' },
                { slot: 1, locationId: 'a', name: 'B', color: '#fff' }
            ],
            0.4
        );
        expect(out).toHaveLength(2);
        expect(out[0]!.x).toBeCloseTo(10 - 0.2);
        expect(out[1]!.x).toBeCloseTo(10 + 0.2);
        expect(out[0]!.y).toBe(5);
    });

    it('keeps groups in different locations independent', () => {
        const out = spreadPlayerMarkersByLocation(
            [
                { slot: 0, x: 10, y: 5, name: 'A', color: '#fff', isSelf: true },
                { slot: 1, x: 20, y: 5, name: 'B', color: '#fff', isSelf: false }
            ],
            [
                { slot: 0, locationId: 'a', name: 'A', color: '#fff' },
                { slot: 1, locationId: 'b', name: 'B', color: '#fff' }
            ]
        );
        expect(out.find((p) => p.slot === 0)?.x).toBe(10);
        expect(out.find((p) => p.slot === 1)?.x).toBe(20);
    });

    it('skips markers without a known position entry', () => {
        const out = spreadPlayerMarkersByLocation(
            [{ slot: 0, x: 5, y: 5, name: 'A', color: '#fff', isSelf: true }],
            []
        );
        expect(out).toEqual([]);
    });
});
