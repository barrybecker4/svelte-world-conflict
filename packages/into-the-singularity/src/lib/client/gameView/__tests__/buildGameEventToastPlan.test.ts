import { describe, expect, it } from 'vitest';
import { buildGameEventToastPlan } from '../buildGameEventToastPlan';
import { SOUNDS } from '$lib/client/audio/sounds';
import type { GameEvent } from '$lib/game/types';

function ev(partial: Partial<GameEvent> & Pick<GameEvent, 'id' | 'type' | 'title'>): GameEvent {
    return {
        description: '',
        ...partial
    } as GameEvent;
}

describe('buildGameEventToastPlan', () => {
    it('maps tech_unlock agi to milestone headline', () => {
        const plan = buildGameEventToastPlan([
            ev({
                id: '1',
                type: 'tech_unlock',
                title: 'T',
                data: { milestone: 'agi' }
            })
        ]);
        expect(plan[0].milestoneHeadline?.headline).toBe('AGI achieved');
        expect(plan[0].sound).toBeUndefined();
    });

    it('maps patent_discovered to patent sound and floating headline', () => {
        const plan = buildGameEventToastPlan([
            ev({ id: '2', type: 'patent_discovered', title: 'P', companyId: 'c1' })
        ]);
        expect(plan[0].sound).toBe(SOUNDS.PATENT_ISSUED);
        expect(plan[0].floatingHeadline?.text).toBe('Patent acquired!');
    });

    it('policy_resolved includes policy sound', () => {
        const plan = buildGameEventToastPlan([
            ev({ id: '3', type: 'policy_resolved', title: 'Vote' })
        ]);
        expect(plan[0].sound).toBe(SOUNDS.POLICY_RESULT);
    });
});
