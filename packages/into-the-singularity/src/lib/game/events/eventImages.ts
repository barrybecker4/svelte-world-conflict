/**
 * Black Swan event dialog image paths.
 * Convention: static/events/<eventId>.jpg is served as /events/<eventId>.jpg.
 * Add a file to static/events/ named by event id to show an image in the Black Swan modal.
 * Prefer images without text overlays—the dialog title and description already provide that.
 */
import { getStaticImagePath } from '$lib/game/utils/imagePaths';

export function getBlackSwanEventImagePath(eventId: string): string {
    return getStaticImagePath('events', eventId);
}
