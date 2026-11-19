import type { GameEvent } from '#lib/game/types.js';
import { getPolicyImagePath } from '#lib/game/policy/policyImages.js';
import { getStaticImagePath } from '#lib/game/utils/imagePaths.js';

export function getBlackSwanEventImagePath(eventId: string): string {
    return getStaticImagePath('events', eventId);
}

export function getTechMilestoneEventImagePath(milestoneId: string): string {
    return getStaticImagePath('events/tech', milestoneId);
}

export function getEventLogHoverImagePath(event: GameEvent): string | null {
    const d = event.data as Record<string, unknown> | undefined;
    switch (event.type) {
        case 'black_swan':
        case 'world_event': {
            const eventId = d?.eventId;
            if (typeof eventId !== 'string' || !eventId) return null;
            return getBlackSwanEventImagePath(eventId);
        }
        case 'policy_resolved': {
            const questionId = d?.questionId;
            if (typeof questionId !== 'string' || !questionId) return null;
            return getPolicyImagePath(questionId);
        }
        case 'tech_unlock': {
            const milestone = d?.milestone;
            if (typeof milestone !== 'string' || !milestone) return null;
            return getTechMilestoneEventImagePath(milestone);
        }
        default:
            return null;
    }
}
