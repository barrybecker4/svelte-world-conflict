import { describe, it, expect } from 'vitest';
import { applyMapUpdate, createExplorationMap } from './explorationMap';
import {
    extractLocationLabelsFromText,
    inferMapUpdate,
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
});
