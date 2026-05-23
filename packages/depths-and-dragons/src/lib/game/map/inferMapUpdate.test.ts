import { describe, it, expect } from 'vitest';
import { applyMapUpdate, createExplorationMap } from './explorationMap';
import {
    extractLocationLabelsFromText,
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
                ]
            },
            [0]
        );
        map.positions['0'] = 'entry';

        const update = inferMapUpdate({
            map,
            narrative: 'You step into the North Room.',
            eventTexts: [],
            witnessingSlots: [0],
            bookkeepingHadMove: true
        });

        expect(update.move?.length ?? 0).toBe(0);
    });

    it('mergeMapUpdates keeps bookkeeping move per slot over inferred', () => {
        const merged = mergeMapUpdates(
            { move: [{ slot: '0', locationId: 'east-room' }] },
            { move: [{ slot: '0', locationId: 'north-room' }] }
        );
        expect(merged?.move).toEqual([{ slot: '0', locationId: 'east-room' }]);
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
});
