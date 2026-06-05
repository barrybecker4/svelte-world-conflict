import { describe, it, expect } from 'vitest';
import { createExplorationMap, applyMapUpdate } from '../explorationMap';
import { regionCenter } from '../explorationMapGrid';
import {
    inferConnectDirectionFromCoords,
    inferDirectionFromLabel,
    resolveDiscoverConnectDirection,
    connectionKey,
    graphOffset
} from './mapDirections';

describe('mapDirections', () => {
    it.each([
        ['e', (a: { x: number; y: number }, b: { x: number; y: number }) => b.x > a.x, (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(b.y - a.y)],
        [
            'w',
            (a: { x: number; y: number }, b: { x: number; y: number }) => b.x < a.x,
            (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(b.y - a.y)
        ],
        [
            'n',
            (a: { x: number; y: number }, b: { x: number; y: number }) => b.y < a.y,
            (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(b.x - a.x)
        ],
        [
            's',
            (a: { x: number; y: number }, b: { x: number; y: number }) => b.y > a.y,
            (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(b.x - a.x)
        ]
    ] as const)(
        'places a new room in the %s direction when connectDirection matches compass',
        (dir, checkPrimary, checkSecondary) => {
            const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
            const startCenter = regionCenter(map.regions!.start!);
            const roomId = `${dir}-room`;
            applyMapUpdate(
                map,
                {
                    discover: [
                        {
                            id: roomId,
                            label: `${dir} room`,
                            connectFrom: 'start',
                            connectDirection: dir
                        }
                    ]
                },
                [0]
            );
            const childCenter = regionCenter(map.regions![roomId]!);
            expect(checkPrimary(startCenter, childCenter)).toBe(true);
            expect(checkSecondary(startCenter, childCenter)).toBeLessThan(3);
            const parent = map.locations.start!;
            const child = map.locations[roomId]!;
            expect(inferConnectDirectionFromCoords(parent, child)).toBe(dir);
        }
    );

    it('infers direction from location label prefix', () => {
        expect(inferDirectionFromLabel('East Hall')).toBe('e');
        expect(inferDirectionFromLabel('North Passage')).toBe('n');
    });

    it('resolveDiscoverConnectDirection prefers connectDirection over label', () => {
        expect(
            resolveDiscoverConnectDirection({
                label: 'North Passage',
                connectDirection: 'w'
            })
        ).toBe('w');
        expect(
            resolveDiscoverConnectDirection({
                label: 'East Hall'
            })
        ).toBe('e');
    });

    it('places East Hall east of start when connectDirection omitted', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            { discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'start' }] },
            [0]
        );
        const parent = map.locations.start!;
        const child = map.locations['east-hall']!;
        expect(inferConnectDirectionFromCoords(parent, child)).toBe('e');
    });

    it('graphOffset and connectionKey', () => {
        expect(graphOffset('n', 2)).toEqual({ dx: 0, dy: -2 });
        expect(connectionKey('a', 'b')).toBe('a|b');
        expect(connectionKey('b', 'a')).toBe('a|b');
    });
});
