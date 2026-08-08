import { describe, expect, it } from 'vitest';
import { CURATED_TOPICS, findCuratedTopic } from './topics';

describe('curated topics', () => {
    it('has unique topic ids', () => {
        const ids = CURATED_TOPICS.map(t => t.id);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('findCuratedTopic returns hit and miss', () => {
        expect(findCuratedTopic('arithmetic-integers')?.label).toBe('Arithmetic with Integers');
        expect(findCuratedTopic('missing-topic')).toBeUndefined();
    });

    it('keeps contiguous sub-skill order per topic', () => {
        for (const topic of CURATED_TOPICS) {
            const orders = topic.subSkills.map(sk => sk.order).sort((a, b) => a - b);
            expect(orders[0]).toBe(1);
            for (let i = 1; i < orders.length; i++) {
                expect(orders[i]).toBe(orders[i - 1]! + 1);
            }
        }
    });
});
