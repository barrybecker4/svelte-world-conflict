import { describe, it, expect } from 'vitest';
import { createExplorationMap, applyMapUpdate } from './explorationMap';
import { regionCenter } from './explorationMapGrid';
import { inferMapUpdate } from './inferMapUpdate';
import {
    hasMovementLanguage,
    inferConnectDirectionFromCoords,
    inferDirectionFromLabel,
    inferTravelDirection,
    parseTravelDirectionSequence,
    resolveDiscoverConnectDirection
} from './mapDirections';

describe('mapDirections', () => {
    it.each([
        ['e', (a: { x: number; y: number }, b: { x: number; y: number }) => b.x > a.x, (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(b.y - a.y)],
        ['w', (a, b) => b.x < a.x, (a, b) => Math.abs(b.y - a.y)],
        ['n', (a, b) => b.y < a.y, (a, b) => Math.abs(b.x - a.x)],
        ['s', (a, b) => b.y > a.y, (a, b) => Math.abs(b.x - a.x)]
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

    it('infers south corridor travel and moves the party', () => {
        const map = createExplorationMap([0, 1], {
            id: 'entry',
            label: 'Entry',
            x: 0,
            y: 0
        })!;
        const update = inferMapUpdate({
            map,
            narrative: 'You move 30 feet south down a narrow corridor, torches flickering on the stone.',
            eventTexts: [{ kind: 'travel', text: 'Moved south along corridor' }],
            witnessingSlots: [0, 1]
        });
        expect(update.move?.length).toBeGreaterThan(0);
        const corridor = update.discover?.find((d) => d.id.endsWith('-s-passage'));
        expect(corridor).toBeDefined();
        expect(corridor?.connectDirection).toBe('s');
    });

    it('infers creature presence in the current scene', () => {
        const map = createExplorationMap([0], { id: 'cave', label: 'Cave', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative: 'Five kobolds crouch among the rubble, spears raised.',
            eventTexts: [{ kind: 'combat', text: 'Kobolds attack' }],
            witnessingSlots: [0]
        });
        expect(update.present?.some((p) => p.entityId.includes('kobold') && p.count === 5)).toBe(true);
    });

    it('prefers west door over earlier north mention', () => {
        const dir = inferTravelDirection(
            'To the north the corridor continues, but you turn back and enter through the west door into a side chamber.'
        );
        expect(dir).toBe('w');
    });

    it('infers west from through the western door', () => {
        expect(inferTravelDirection('You pass through the western door into a dusty vault.')).toBe('w');
    });

    it('infers west connectDirection when entering through the west door', () => {
        const map = createExplorationMap([0], { id: 'hall', label: 'Hall', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative:
                'The party pushes open the west door and steps into the Mossy Antechamber, damp air rolling out.',
            eventTexts: [{ kind: 'travel', text: 'Entered west room' }],
            witnessingSlots: [0]
        });
        const discover = update.discover?.find((d) => d.id.includes('antechamber') || d.id.includes('mossy'));
        expect(discover?.connectDirection).toBe('w');
        expect(discover?.connectFrom).toBe('hall');
    });

    it('does not treat northwest as north', () => {
        expect(inferTravelDirection('You scout the northwest corner of the hall.')).toBeUndefined();
    });

    it('infers east from pass through east passage', () => {
        expect(inferTravelDirection('The party passes through the east passage.')).toBe('e');
    });

    it('infers direction from location label prefix', () => {
        expect(inferDirectionFromLabel('East Hall')).toBe('e');
        expect(inferDirectionFromLabel('North Passage')).toBe('n');
    });

    it('treats head up the stairs to the surface as movement', () => {
        expect(hasMovementLanguage('head up the stairs to the surface')).toBe(true);
    });

    it('does not treat ambient north corridor as movement', () => {
        expect(
            hasMovementLanguage('The corridor to the north continues into darkness.')
        ).toBe(false);
    });

    it('resolveDiscoverConnectDirection prefers travel over label when moving', () => {
        expect(
            resolveDiscoverConnectDirection({
                label: 'North Hall',
                travelDirection: 'e',
                hasMovement: true
            })
        ).toBe('e');
        expect(
            resolveDiscoverConnectDirection({
                label: 'North Passage',
                connectDirection: 'w',
                travelDirection: 'e',
                hasMovement: true
            })
        ).toBe('e');
        expect(
            resolveDiscoverConnectDirection({
                label: 'East Hall',
                connectDirection: 'w'
            })
        ).toBe('w');
    });

    it('does not infer travel direction from ambient north mention', () => {
        expect(
            inferTravelDirection('The corridor to the north continues into darkness.')
        ).toBeUndefined();
    });

    it('does not infer travel from ambient east door mention', () => {
        expect(
            hasMovementLanguage('An east door stands slightly ajar across the chamber.')
        ).toBe(false);
        expect(
            inferTravelDirection('An east door stands slightly ajar across the chamber.')
        ).toBeUndefined();
    });

    it('does not infer travel from non-movement "continues" prose', () => {
        const text = 'The vortex continues to churn while an east doorway stands open in the far wall.';
        expect(hasMovementLanguage(text)).toBe(false);
        expect(inferTravelDirection(text)).toBeUndefined();
    });

    it('infers east from player turns before narrative', () => {
        expect(
            inferTravelDirection('You step into the North Hall.', '[Briana / action] go east')
        ).toBe('e');
    });

    it('infers west from imperative player turn "head west"', () => {
        expect(
            inferTravelDirection('The corridor to the south continues into darkness.', '[Barry / action] head west')
        ).toBe('w');
    });

    it('infers south from take the hidden southern passage', () => {
        expect(
            inferTravelDirection('', '[Bi / OOC Ask] take the hidden southern passage')
        ).toBe('s');
        expect(hasMovementLanguage('[Bi / OOC Ask] take the hidden southern passage')).toBe(true);
    });

    it('infers south from head through the passage in the south', () => {
        const text = 'head through the passage in the south';
        expect(hasMovementLanguage(text)).toBe(true);
        expect(inferTravelDirection(text, '[Barry] head through the passage in the south')).toBe('s');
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

    it('parses compound travel directions in order', () => {
        expect(parseTravelDirectionSequence('go south then west')).toEqual(['s', 'w']);
        expect(parseTravelDirectionSequence('head north, then go east')).toEqual(['n', 'e']);
    });
});
