import { describe, expect, it } from 'vitest';
import { BLACK_SWAN_EVENTS } from '$lib/game/events/definitions';
import { TECH_MILESTONES } from '$lib/game/techTree/techTreeMilestones';
import type { TradableAsset } from '$lib/game/types';

const VALID_ASSET_TARGETS = new Set<TradableAsset>([
    'stock_index',
    'bond_index',
    'gold',
    'bitcoin',
    'real_estate'
]);

describe('event definition integrity', () => {
    it('references only known event ids in cascades and blockers', () => {
        const eventIds = new Set(BLACK_SWAN_EVENTS.map((event) => event.id));

        for (const event of BLACK_SWAN_EVENTS) {
            for (const cascadeTrigger of event.cascadeTriggers) {
                expect(eventIds.has(cascadeTrigger.targetEvent), `${event.id} -> ${cascadeTrigger.targetEvent}`).toBe(true);
            }

            for (const blockedEventId of event.blockedByEvents ?? []) {
                expect(eventIds.has(blockedEventId), `${event.id} blockedBy ${blockedEventId}`).toBe(true);
            }
        }
    });

    it('uses only known tech milestone ids and asset targets in event effects', () => {
        const milestoneIds = new Set(TECH_MILESTONES.map((milestone) => milestone.id));

        for (const event of BLACK_SWAN_EVENTS) {
            const effects = [...event.primaryEffects, ...event.secondaryEffects.map((secondary) => secondary.effect)];
            for (const effect of effects) {
                if (effect.type === 'tech_milestone_unlock') {
                    expect(milestoneIds.has(effect.target), `${event.id} unlocks ${effect.target}`).toBe(true);
                }

                if (effect.type === 'asset_price_change') {
                    expect(VALID_ASSET_TARGETS.has(effect.target), `${event.id} targets ${effect.target}`).toBe(true);
                }
            }
        }
    });
});
