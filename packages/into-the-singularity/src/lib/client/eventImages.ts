import { getStaticImagePath } from '$lib/game/utils/imagePaths';

export function getBlackSwanEventImagePath(eventId: string): string {
    return getStaticImagePath('events', eventId);
}
