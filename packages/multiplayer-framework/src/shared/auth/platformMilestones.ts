/**
 * Milestone badges derived from PlatformActivity counters (no separate store).
 */

import type { PlatformActivity } from './types';

export type PlatformMilestoneId = 'first_game' | 'games_5' | 'games_25' | 'games_100';

export interface PlatformMilestone {
    id: PlatformMilestoneId;
    label: string;
    description: string;
    threshold: number;
    unlocked: boolean;
}

const COMPLETED_MILESTONES: Array<{
    id: PlatformMilestoneId;
    label: string;
    description: string;
    threshold: number;
}> = [
    {
        id: 'first_game',
        label: 'First finish',
        description: 'Complete your first game while signed in.',
        threshold: 1
    },
    {
        id: 'games_5',
        label: 'Warming up',
        description: 'Complete 5 games.',
        threshold: 5
    },
    {
        id: 'games_25',
        label: 'Regular',
        description: 'Complete 25 games.',
        threshold: 25
    },
    {
        id: 'games_100',
        label: 'Centurion',
        description: 'Complete 100 games.',
        threshold: 100
    }
];

export function derivePlatformMilestones(activity: PlatformActivity | null | undefined): PlatformMilestone[] {
    const completed = activity?.gamesCompleted ?? 0;
    return COMPLETED_MILESTONES.map(m => ({
        ...m,
        unlocked: completed >= m.threshold
    }));
}
