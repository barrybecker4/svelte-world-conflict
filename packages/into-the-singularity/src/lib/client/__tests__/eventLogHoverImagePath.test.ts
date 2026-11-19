import { describe, expect, it } from 'vitest';
import { getEventLogHoverImagePath, getTechMilestoneEventImagePath } from '#lib/client/eventImages.js';
import type { GameEvent } from '#lib/game/types.js';

function baseEvent(overrides: Partial<GameEvent>): GameEvent {
    return {
        id: 'e1',
        type: 'macro_change',
        timestamp: new Date(),
        title: 't',
        description: 'd',
        ...overrides
    };
}

describe('getTechMilestoneEventImagePath', () => {
    it('uses events/tech directory', () => {
        expect(getTechMilestoneEventImagePath('proto_agi')).toBe('/events/tech/proto_agi.jpg');
    });
});

describe('getEventLogHoverImagePath', () => {
    it('maps black_swan with eventId', () => {
        expect(
            getEventLogHoverImagePath(
                baseEvent({
                    type: 'black_swan',
                    data: { eventId: 'major_pandemic' }
                })
            )
        ).toBe('/events/major_pandemic.jpg');
    });

    it('maps world_event with eventId', () => {
        expect(
            getEventLogHoverImagePath(
                baseEvent({
                    type: 'world_event',
                    data: { eventId: 'bitcoin_standard_approaching' }
                })
            )
        ).toBe('/events/bitcoin_standard_approaching.jpg');
    });

    it('maps gradual btc_transition world events to their event id image', () => {
        expect(
            getEventLogHoverImagePath(
                baseEvent({
                    type: 'world_event',
                    data: { eventId: 'btc_transition_dual_legal_tender' }
                })
            )
        ).toBe('/events/btc_transition_dual_legal_tender.jpg');
    });

    it('maps policy_resolved with questionId', () => {
        expect(
            getEventLogHoverImagePath(
                baseEvent({
                    type: 'policy_resolved',
                    data: { questionId: 'ai_own_property' }
                })
            )
        ).toBe('/policy/ai_own_property.jpg');
    });

    it('maps tech_unlock with milestone', () => {
        expect(
            getEventLogHoverImagePath(
                baseEvent({
                    type: 'tech_unlock',
                    data: { milestone: 'fusion_net_gain' }
                })
            )
        ).toBe('/events/tech/fusion_net_gain.jpg');
    });

    it('returns null when eventId is missing for black_swan', () => {
        expect(getEventLogHoverImagePath(baseEvent({ type: 'black_swan', data: {} }))).toBe(null);
    });

    it('returns null for unrelated event types', () => {
        expect(getEventLogHoverImagePath(baseEvent({ type: 'patent_discovered' }))).toBe(null);
        expect(getEventLogHoverImagePath(baseEvent({ type: 'macro_change' }))).toBe(null);
    });
});
