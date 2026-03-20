import { BLACK_SWAN_EVENTS } from '$lib/game/events/eventCatalog';
import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';

export function getEventReturnModifiers(asset: TradableAsset, macro: MacroState, currentDate: Date): number {
    let modifier = 0;

    for (const activeEvent of macro.activeEvents) {
        if (activeEvent.endDate === null) continue;
        if (activeEvent.endDate <= currentDate) continue;

        const eventDefinition = BLACK_SWAN_EVENTS.find(eventItem => eventItem.id === activeEvent.id);
        if (!eventDefinition) continue;
        if (eventDefinition.severity < 3) continue;

        if (eventDefinition.assetsAffected && eventDefinition.assetsAffected.includes(asset)) {
            const dailyPenalty =
                eventDefinition.severity === 5
                    ? -0.0002
                    : eventDefinition.severity === 4
                      ? -0.00015
                      : -0.0001;
            modifier += dailyPenalty;
        }
    }

    return modifier;
}
