/**
 * Generates periodic and company-specific events
 */

import type { GameState } from '$lib/game/types';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { v4 as uuidv4 } from 'uuid';

/**
 * Generate periodic events (world events, macro changes)
 */
export function generatePeriodicEvents(state: GameState): void {
    // World events (political, strikes, etc.) - rare
    if (Math.random() < 0.001) {
        // 0.1% chance per day
        const events = [
            { title: 'Political Leadership Change', desc: 'New political leadership announced in major economy' },
            { title: 'Major Strike', desc: 'Workers strike across multiple industries' },
            { title: 'Civil Unrest', desc: 'Riots reported in major cities' },
            { title: 'Terrorist Attack', desc: 'Security incident reported' },
            { title: 'Economic Summit', desc: 'World leaders meet to discuss economic policy' }
        ];
        const event = events[Math.floor(Math.random() * events.length)];
        appendEvent(state, {
            id: uuidv4(),
            type: 'world_event',
            timestamp: new Date(state.currentDate),
            title: event.title,
            description: event.desc,
            severity: Math.random() < 0.3 ? 3 : 2
        });
    }

    // Macro econometric changes
    if (Math.random() < 0.002) {
        // 0.2% chance per day
        const changes = [
            {
                metric: 'GDP Growth',
                value: state.macro.gdpGrowthRate,
                format: (v: number) => `${(v * 100).toFixed(2)}%`
            },
            {
                metric: 'Inflation Rate',
                value: state.macro.inflationRate,
                format: (v: number) => `${(v * 100).toFixed(2)}%`
            },
            {
                metric: 'Political Stability',
                value: state.macro.politicalStability,
                format: (v: number) => `${v.toFixed(1)}/100`
            }
        ];
        const change = changes[Math.floor(Math.random() * changes.length)];
        appendEvent(state, {
            id: uuidv4(),
            type: 'macro_change',
            timestamp: new Date(state.currentDate),
            title: `${change.metric} Update`,
            description: `Current ${change.metric}: ${change.format(change.value)}`,
            data: { metric: change.metric, value: change.value }
        });
    }
}
