import { describe, it, expect } from 'vitest';
import { applyMapUpdate, createExplorationMap } from './explorationMap';
import {
    bookkeepingHadMeaningfulMove,
    extractLocationLabelsFromText,
    extractMovementLabelsFromText,
    findBestSurfaceLocation,
    hasSurfaceReturnIntent,
    inferDoorStatesFromText,
    inferMapUpdate,
    mergeMapUpdates,
    slugifyLocationLabel
} from './inferMapUpdate';

describe('inferMapUpdate', () => {
    it('extracts named places from narrative', () => {
        const labels = extractLocationLabelsFromText(
            'You descend the worn stairs and enter the Upper Hall. A narrow corridor branches east.'
        );
        expect(labels).toEqual(expect.arrayContaining(['Upper Hall']));
    });

    it('discovers new locations from narrative when bookkeeping omits mapUpdate', () => {
        const map = createExplorationMap([0, 1], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        const update = inferMapUpdate({
            map,
            narrative:
                'The party pushes through the rubble and steps into the Sunless Gallery, a long hall of cracked stone.',
            eventTexts: [{ kind: 'travel', text: 'Entered Sunless Gallery' }],
            witnessingSlots: [0, 1]
        });
        expect(update.discover?.length).toBeGreaterThan(0);
        expect(update.discover?.some((d) => d.id.includes('gallery') || d.label.includes('Gallery'))).toBe(
            true
        );
        expect(update.discover?.[0]?.connectFrom).toBe('ravine-stairs');
    });

    it('slugifies labels for stable ids', () => {
        expect(slugifyLocationLabel('Upper Hall')).toBe('upper-hall');
    });

    it('moves party into existing location mentioned in narrative', () => {
        const map = createExplorationMap([0, 1], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        applyMapUpdate(
            map,
            {
                discover: [{ id: 'upper-hall', label: 'Upper Hall', connectFrom: 'ravine-stairs' }]
            },
            [0, 1]
        );
        map.positions['0'] = 'ravine-stairs';
        map.positions['1'] = 'ravine-stairs';

        const update = inferMapUpdate({
            map,
            narrative: 'You step into the Upper Hall, torches guttering along the walls.',
            eventTexts: [],
            witnessingSlots: [0, 1]
        });

        expect(update.move?.length).toBeGreaterThan(0);
        expect(update.move?.every((m) => m.locationId === 'upper-hall')).toBe(true);
        expect(update.discover?.length ?? 0).toBe(0);
    });

    it('does not move party when another room is only mentioned', () => {
        const map = createExplorationMap([0, 1], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        applyMapUpdate(
            map,
            {
                discover: [{ id: 'north-hall', label: 'North Hall', connectFrom: 'ravine-stairs' }]
            },
            [0, 1]
        );
        map.positions['0'] = 'ravine-stairs';
        map.positions['1'] = 'ravine-stairs';

        const update = inferMapUpdate({
            map,
            narrative:
                'You hear movement in the North Hall. The corridor to the north continues into darkness.',
            eventTexts: [],
            witnessingSlots: [0, 1]
        });

        expect(update.move?.length ?? 0).toBe(0);
    });

    it('moves east on pass through east passage', () => {
        const map = createExplorationMap([0], {
            id: 'entry',
            label: 'Entry',
            x: 0,
            y: 0
        })!;
        const update = inferMapUpdate({
            map,
            narrative: 'The party passes through the east passage into damp stone.',
            eventTexts: [],
            witnessingSlots: [0]
        });
        expect(update.move?.length).toBeGreaterThan(0);
        const corridor = update.discover?.find((d) => d.id.endsWith('-e-passage'));
        expect(corridor).toBeDefined();
        expect(corridor?.connectDirection).toBe('e');
    });

    it('skips inferred moves when bookkeeping already moved', () => {
        const map = createExplorationMap([0], { id: 'entry', label: 'Entry', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    { id: 'east-room', label: 'East Room', connectFrom: 'entry', connectDirection: 'e' },
                    { id: 'north-room', label: 'North Room', connectFrom: 'entry', connectDirection: 'n' }
                ],
                move: [{ slot: '0', locationId: 'north-room' }]
            },
            [0]
        );

        const update = inferMapUpdate({
            map,
            narrative: 'You step into the East Room.',
            eventTexts: [],
            witnessingSlots: [0],
            bookkeepingHadMove: true
        });

        expect(update.move?.length ?? 0).toBe(0);
    });

    it('mergeMapUpdates keeps bookkeeping move per slot over inferred', () => {
        const map = createExplorationMap([0], { id: 'entry', label: 'Entry', x: 0, y: 0 })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    { id: 'east-room', label: 'East Room', connectFrom: 'entry', connectDirection: 'e' },
                    { id: 'north-room', label: 'North Room', connectFrom: 'entry', connectDirection: 'n' }
                ]
            },
            [0]
        );
        const merged = mergeMapUpdates(
            { move: [{ slot: '0', locationId: 'east-room' }] },
            { move: [{ slot: '0', locationId: 'north-room' }] },
            map
        );
        expect(merged?.move).toEqual([{ slot: '0', locationId: 'east-room' }]);
    });

    it('bookkeepingHadMeaningfulMove is false when move targets an undiscovered id', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        map.positions['0'] = 'start';
        expect(
            bookkeepingHadMeaningfulMove(map, [{ slot: '0', locationId: 'crypt-entry' }])
        ).toBe(false);
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'crypt-entry',
                        label: 'Crypt Entry',
                        connectFrom: 'start',
                        connectDirection: 's'
                    }
                ]
            },
            [0]
        );
        expect(bookkeepingHadMeaningfulMove(map, [{ slot: '0', locationId: 'crypt-entry' }])).toBe(
            true
        );
    });

    it('creates south passage for bare descend command', () => {
        const map = createExplorationMap([0], { id: 'barrow', label: 'Barrow', x: 0, y: 0 })!;
        map.positions['0'] = 'barrow';
        const update = inferMapUpdate({
            map,
            narrative: 'Ash swirls as you descend the sunken stair.',
            eventTexts: [],
            witnessingSlots: [0],
            playerTurns: '[Barry / action] descend'
        });
        expect(update.move?.[0]?.locationId).toBe('barrow-s-passage');
        expect(update.discover?.some((d) => d.id === 'barrow-s-passage')).toBe(true);
    });

    it('treats "to the bottom" travel as descending movement, not a location label', () => {
        const map = createExplorationMap([0], { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 })!;
        map.positions['0'] = 'ravine-stairs';
        const update = inferMapUpdate({
            map,
            narrative:
                'Bar follows Fifi to the bottom of the ravine, boots scraping stone as they descend.',
            eventTexts: [{ kind: 'travel', text: 'Bar follows Fifi to the bottom' }],
            witnessingSlots: [0],
            playerTurns: '[Bar / action] follow fifi to the bottom'
        });
        expect(update.move?.[0]?.locationId).toBe('ravine-stairs-s-passage');
        expect(update.discover?.some((d) => d.id === 'bottom')).toBe(false);
    });

    it('does not infer long prose fragments as locations', () => {
        const map = createExplorationMap([0], { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 })!;
        map.positions['0'] = 'ravine-stairs';
        const update = inferMapUpdate({
            map,
            narrative:
                'Flickering shadows make it seem like grasping fingers reach out to snatch at his armor as he descends.',
            eventTexts: [{ kind: 'travel', text: 'descend' }],
            witnessingSlots: [0],
            playerTurns: '[Bar / action] descend'
        });
        expect(update.discover?.some((d) => d.id === 'out-to-snatch-at-his-armor')).toBe(false);
        expect(update.move?.[0]?.locationId).toBe('ravine-stairs-s-passage');
    });

    it('mergeMapUpdates replaces bookkeeping no-op move with inferred travel', () => {
        const map = createExplorationMap([0], { id: 'grove', label: 'Grove', x: 0, y: 0 })!;
        map.positions['0'] = 'grove';
        const merged = mergeMapUpdates(
            {
                discover: [{ id: 'east-hall', label: 'East Hall', connectFrom: 'grove', connectDirection: 'e' }],
                move: [{ slot: '0', locationId: 'grove' }]
            },
            {
                discover: [
                    {
                        id: 'grove-e-passage',
                        label: 'East Passage',
                        connectFrom: 'grove',
                        connectDirection: 'e',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'grove-e-passage' }]
            },
            map
        );
        expect(merged?.move).toEqual([{ slot: '0', locationId: 'grove-e-passage' }]);
    });

    it('places East Hall discover with east connectDirection from label', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative: 'You step into the East Hall.',
            eventTexts: [],
            witnessingSlots: [0]
        });
        const hall = update.discover?.find((d) => d.id === 'east-hall' || d.label === 'East Hall');
        expect(hall?.connectDirection).toBe('e');
    });

    it('prefers east travel over North Hall label when player says go east', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative: 'You step into the North Hall, torches guttering along the walls.',
            eventTexts: [],
            playerTurns: '[Briana / action] go east',
            witnessingSlots: [0]
        });
        const hall = update.discover?.find((d) => d.label === 'North Hall');
        expect(hall?.connectDirection).toBe('e');
    });

    it('does not move east when only an east door is mentioned', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative: 'An east door stands ajar, but the party remains in the current chamber.',
            eventTexts: [{ kind: 'social', text: 'The group inspects the carvings by torchlight.' }],
            playerTurns: '[Aldric / action] inspect the runes',
            witnessingSlots: [0]
        });
        expect(update.move?.length ?? 0).toBe(0);
        expect(update.discover?.some((d) => d.id.endsWith('-e-passage')) ?? false).toBe(false);
    });

    it('does not move after combat when prose only mentions east doorway', () => {
        const map = createExplorationMap([0, 1], { id: 'blood-chamber', label: 'Blood Chamber', x: 0, y: 0 })!;
        map.positions['0'] = 'blood-chamber';
        map.positions['1'] = 'blood-chamber';
        const update = inferMapUpdate({
            map,
            narrative:
                'The twisted creature collapses into stillness. The vortex continues to churn above the altar, and an east doorway stands open in the far wall while the party catches their breath.',
            eventTexts: [{ kind: 'combat', text: 'The twisted creature is defeated.' }],
            witnessingSlots: [0, 1]
        });
        expect(update.move?.length ?? 0).toBe(0);
        expect(update.discover?.some((d) => d.id.endsWith('-e-passage')) ?? false).toBe(false);
    });

    it('moves into discovered room when movement and mention share the same label', () => {
        const map = createExplorationMap([0], { id: 'entry', label: 'Entry', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative:
                'Beyond the arch, the Ember Hall is lined with soot-black braziers. You enter the Ember Hall as ash drifts underfoot.',
            eventTexts: [{ kind: 'travel', text: 'Entered Ember Hall' }],
            witnessingSlots: [0]
        });
        expect(update.discover?.some((d) => d.id === 'ember-hall')).toBe(true);
        expect(update.move?.some((m) => m.locationId === 'ember-hall')).toBe(true);
    });

    it('discovers circular room south and moves when player takes hidden southern passage', () => {
        const narrative =
            'The passage is small, requiring Bi to duck low. As she makes her way through the passage, footsteps echo behind her. The passage eventually leads Bi to a small, circular room, approximately 10 feet in diameter. The room is dominated by a single, ornate mirror.';
        expect(extractMovementLabelsFromText(narrative)).toEqual(
            expect.arrayContaining(['Small, Circular Room'])
        );
        const map = createExplorationMap([0], { id: 'entry-hall', label: 'Entry Hall', x: 0, y: 0 })!;
        map.positions['0'] = 'entry-hall';
        const update = inferMapUpdate({
            map,
            narrative,
            eventTexts: [{ kind: 'travel', text: 'Bi reaches the mirror room' }],
            playerTurns: '[Bi / OOC Ask] take the hidden southern passage',
            witnessingSlots: [0]
        });
        const room = update.discover?.find((d) => d.id === 'small-circular-room');
        expect(room).toBeDefined();
        expect(room?.appearance).toBe('circle');
        expect(room?.connectDirection).toBe('s');
        expect(update.move).toEqual([{ slot: '0', locationId: 'small-circular-room' }]);
        expect(update.move?.some((m) => m.locationId.endsWith('-s-passage')) ?? false).toBe(false);
    });

    it('infers outdoor appearance from sunlit meadow prose', () => {
        const map = createExplorationMap([0], { id: 'start', label: 'Start', x: 0, y: 0 })!;
        const update = inferMapUpdate({
            map,
            narrative:
                'You emerge into a sunlit meadow, grass swaying under open sky.',
            eventTexts: [{ kind: 'travel', text: 'Entered meadow' }],
            witnessingSlots: [0]
        });
        const place = update.discover?.find((d) => d.appearance === 'outdoor');
        expect(place).toBeDefined();
    });

    it('discovers bramble thicket as outdoor when moving east from ravine', () => {
        const opening =
            'A narrow ravine opens into a grove where twisted trees lean over cracked stone.';
        const map = createExplorationMap(
            [0],
            { id: 'ravine-stairs', label: 'Ravine Stairs', x: 0, y: 0 },
            opening
        )!;
        map.positions['0'] = 'ravine-stairs';
        const narrative =
            'As Blob moves east along the edge of the ravine, the twisted tree branches creak in the gentle breeze. To their east, the ravine gives way to a dense thicket of brambles and thick undergrowth. The air is heavy with the scent of damp earth.';
        const update = inferMapUpdate({
            map,
            narrative,
            eventTexts: [{ kind: 'travel', text: 'Blob moves east along the ravine edge' }],
            playerTurns: '[Blob / action] go east without descending into the ravine',
            witnessingSlots: [0]
        });
        const place =
            update.discover?.find((d) => d.appearance === 'outdoor') ??
            update.discover?.find((d) => d.id.includes('thicket') || d.id.includes('bramble'));
        expect(place).toBeDefined();
        expect(place?.appearance).toBe('outdoor');
        expect(update.move?.some((m) => m.locationId === place?.id)).toBe(true);
        expect(update.discover?.some((d) => d.id.endsWith('-e-passage')) ?? false).toBe(false);
    });

    it('moves only the traveling PC when another stays behind in the same thread', () => {
        const map = createExplorationMap([0, 1], {
            id: 'entry',
            label: 'Entry Chamber',
            x: 0,
            y: 0
        })!;
        map.positions['0'] = 'entry';
        map.positions['1'] = 'entry';
        const sheets = {
            '0': { name: 'Bar' },
            '1': { name: 'Fifi' }
        } as Record<string, { name: string }>;
        const update = inferMapUpdate({
            map,
            narrative:
                'Bar ventures further east, leaving Fifi to study the mysterious tome. The passage opens into a storage area.',
            eventTexts: [{ kind: 'travel', text: 'Bar enters the storage area' }],
            playerTurns: 'Fifi reads the book, while Bar continues on to the east by himself.',
            witnessingSlots: [0, 1],
            sheets: sheets as never
        });
        expect(update.move?.map((m) => m.slot)).toEqual(['0']);
    });

    it('returns to existing grove when narrative leads party back to town', () => {
        const map = createExplorationMap([0, 1], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    },
                    {
                        id: 'grove',
                        label: 'Twisted Grove',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 'n',
                        appearance: 'outdoor'
                    }
                ],
                move: [{ slot: '0', locationId: 'entry-chamber' }]
            },
            [0, 1]
        );
        map.locationLevels!['grove'] = 0;
        map.positions['0'] = 'entry-chamber';
        map.positions['1'] = 'entry-chamber';

        expect(hasSurfaceReturnIntent('Bar leads the prisoners all the way back to the town')).toBe(
            true
        );
        expect(findBestSurfaceLocation(map)).toBe('grove');

        const update = inferMapUpdate({
            map,
            narrative:
                'As Bar leads the freed villagers all the way back to the town, they walk in silence through the familiar woods.',
            eventTexts: [{ kind: 'travel', text: 'Returned to town' }],
            playerTurns: 'take the prisoners all the way back to the town and wait for Fifi there.',
            witnessingSlots: [0, 1],
            sheets: { '0': { name: 'Bar' }, '1': { name: 'Fifi' } } as never
        });
        expect(update.move?.every((m) => m.locationId === 'grove')).toBe(true);
    });

    it('discovers town square when returning to town with no surface location on map', () => {
        const map = createExplorationMap([0], {
            id: 'ravine-stairs',
            label: 'Ravine Stairs',
            x: 0,
            y: 0
        })!;
        applyMapUpdate(
            map,
            {
                discover: [
                    {
                        id: 'entry-chamber',
                        label: 'Entry Chamber',
                        connectFrom: 'ravine-stairs',
                        connectDirection: 's'
                    }
                ],
                move: [{ slot: '0', locationId: 'entry-chamber' }]
            },
            [0]
        );
        const update = inferMapUpdate({
            map,
            narrative: 'The party emerges back to the surface and heads to the nearest town.',
            eventTexts: [{ kind: 'travel', text: 'Returned to town' }],
            playerTurns: 'go back to the nearest town',
            witnessingSlots: [0]
        });
        expect(update.move?.some((m) => m.locationId === 'town-square')).toBe(true);
        expect(update.discover?.some((d) => d.id === 'town-square')).toBe(true);
    });

    it('opens west door when narrative smashes through it', () => {
        const map = createExplorationMap([0], {
            id: 'entry-chamber',
            label: 'Entry Chamber',
            x: 0,
            y: 0
        })!;
        map.locations['trapped-corridor'] = { label: 'Trapped Corridor', x: -1, y: 0 };
        map.connections.push({
            from: 'entry-chamber',
            to: 'trapped-corridor',
            doorOpen: false
        });
        const states = inferDoorStatesFromText(
            'Bari smashes through the door on the west and slips through the opening.',
            map,
            'entry-chamber'
        );
        expect(states).toHaveLength(1);
        expect(states[0]).toMatchObject({
            from: 'entry-chamber',
            to: 'trapped-corridor',
            open: true
        });
    });

    it('opens south passage for tunnel travel prose', () => {
        const map = createExplorationMap([0], {
            id: 'sealed-doors',
            label: 'Sealed Stone Doors',
            x: 0,
            y: 0
        })!;
        map.locations['guardian-hall'] = { label: 'Guardian Hall', x: 0, y: 2 };
        map.connections.push({
            from: 'sealed-doors',
            to: 'guardian-hall',
            doorOpen: false
        });
        const states = inferDoorStatesFromText(
            'go down the tunnel to the south',
            map,
            'sealed-doors'
        );
        expect(states).toHaveLength(1);
        expect(states[0]).toMatchObject({
            from: 'sealed-doors',
            to: 'guardian-hall',
            open: true
        });
    });

    it('opens south passage when OOC reveals a tunnel to the south', () => {
        const map = createExplorationMap([0], {
            id: 'sealed-doors',
            label: 'Sealed Stone Doors',
            x: 0,
            y: 0
        })!;
        map.locations['guardian-hall'] = { label: 'Guardian Hall', x: 0, y: 2 };
        map.connections.push({
            from: 'sealed-doors',
            to: 'guardian-hall',
            doorOpen: false
        });
        const states = inferDoorStatesFromText(
            'You notice a narrow tunnel leading south from this chamber.',
            map,
            'sealed-doors'
        );
        expect(states).toHaveLength(1);
        expect(states[0]?.open).toBe(true);
    });

    it('opens passage west when player says the way is open', () => {
        const map = createExplorationMap([0], {
            id: 'entry-chamber',
            label: 'Entry Chamber',
            x: 0,
            y: 0
        })!;
        map.locations['trapped-corridor'] = { label: 'Trapped Corridor', x: -1, y: 0 };
        map.connections.push({
            from: 'entry-chamber',
            to: 'trapped-corridor',
            doorOpen: false
        });
        const states = inferDoorStatesFromText(
            'go west now that the way is open',
            map,
            'entry-chamber'
        );
        expect(states).toHaveLength(1);
        expect(states[0]?.open).toBe(true);
    });
});
