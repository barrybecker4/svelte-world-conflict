/**
 * Ambient flavor events (bulletins): config-aligned daily hazards with macro stress scaling (Phase 4).
 */

import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import type { GameState } from '#lib/game/types.js';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import {
    AMBIENT_EVENT_DAILY_P_CAP,
    DEFAULT_AMBIENT_EVENT_STRESS_SENSITIVITY,
    DEFAULT_AMBIENT_MACRO_BULLETIN_DAILY_P,
    DEFAULT_AMBIENT_WORLD_EVENT_DAILY_P
} from '#lib/game/constants/ambientEvents.js';
import { v4 as uuidv4 } from 'uuid';
import { ambientMacroStressMultiplier } from './ambientEventHazards';

const WORLD_EVENT_TEMPLATES = [
    { title: 'Political Leadership Change', desc: 'New political leadership announced in major economy' },
    { title: 'Major Strike', desc: 'Workers strike across multiple industries' },
    { title: 'Civil Unrest', desc: 'Riots reported in major cities' },
    { title: 'Terrorist Attack', desc: 'Security incident reported' },
    { title: 'Economic Summit', desc: 'World leaders meet to discuss economic policy' }
] as const;

/**
 * Generate periodic ambient events (world bulletins, macro readouts). Uses `simulationRng` only.
 */
export function generatePeriodicEvents(state: GameState, simulationRng: RandomNumberGenerator): void {
    const cfg = state.config;
    if (cfg.ambientEventsEnabled === false) return;

    const stress = ambientMacroStressMultiplier(
        state.macro,
        cfg.ambientEventStressSensitivity ?? DEFAULT_AMBIENT_EVENT_STRESS_SENSITIVITY
    );
    const baseWorld = cfg.ambientWorldEventDailyP ?? DEFAULT_AMBIENT_WORLD_EVENT_DAILY_P;
    const baseMacro = cfg.ambientMacroBulletinDailyP ?? DEFAULT_AMBIENT_MACRO_BULLETIN_DAILY_P;
    const pWorld = Math.min(AMBIENT_EVENT_DAILY_P_CAP, baseWorld * stress);
    const pMacroBulletin = Math.min(AMBIENT_EVENT_DAILY_P_CAP, baseMacro * stress);

    if (simulationRng.next() < pWorld) {
        const idx = simulationRng.nextInt(0, WORLD_EVENT_TEMPLATES.length - 1);
        const event = WORLD_EVENT_TEMPLATES[idx];
        appendEvent(state, {
            id: uuidv4(),
            type: 'world_event',
            timestamp: new Date(state.currentDate),
            title: event.title,
            description: event.desc,
            severity: simulationRng.next() < 0.3 ? 3 : 2
        });
    }

    if (simulationRng.next() < pMacroBulletin) {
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
                format: (v: number) => `${Math.round(Math.min(100, Math.max(0, v * 100)))} / 100`
            }
        ] as const;
        const cidx = simulationRng.nextInt(0, changes.length - 1);
        const change = changes[cidx];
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
