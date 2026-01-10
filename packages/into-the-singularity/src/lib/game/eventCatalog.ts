// Black Swan Events Catalog

import type { BlackSwanEvent } from './types';
import { BLACK_SWAN_EVENTS } from './events/eventDefinitions';

export { BLACK_SWAN_EVENTS };

/**
 * Get all events that match prerequisites
 */
export function getAvailableEvents(
    macro: { achievedMilestones: string[]; unemploymentRate: number },
    gameYear: number
): BlackSwanEvent[] {
    return BLACK_SWAN_EVENTS.filter(event => {
        // Check prerequisites
        if (event.prerequisites) {
            for (const prereq of event.prerequisites) {
                // Check unemployment for civil_unrest (special case)
                if (prereq === 'unemployment_16') {
                    if (macro.unemploymentRate < 0.15) {
                        return false; // Prerequisite not met
                    }
                    continue; // Prerequisite met
                }
                // Check tech milestones
                if (!macro.achievedMilestones.includes(prereq)) {
                    return false; // Prerequisite not met
                }
            }
        }
        return true;
    });
}
