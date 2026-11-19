import { describe, expect, it } from 'vitest';
import { pruneOccurredEventIds } from '#lib/game/events/processor/core.js';
import { MAX_OCCURRED_EVENT_IDS } from '#lib/game/constants/gameConstants.js';

describe('pruneOccurredEventIds', () => {
    it('keeps recent ids and preserves blocker ids that would otherwise be trimmed', () => {
        const occurredEventIds = Array.from({ length: MAX_OCCURRED_EVENT_IDS + 3 }, (_, index) => `event_${index}`);
        occurredEventIds[0] = 'bitcoin_standard';

        pruneOccurredEventIds(occurredEventIds);

        expect(occurredEventIds).toContain('bitcoin_standard');
        expect(occurredEventIds).toContain(`event_${MAX_OCCURRED_EVENT_IDS + 2}`);
        expect(occurredEventIds.length).toBeLessThanOrEqual(MAX_OCCURRED_EVENT_IDS + 1);
    });
});
