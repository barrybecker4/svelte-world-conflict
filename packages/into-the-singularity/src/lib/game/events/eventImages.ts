/**
 * Black Swan event dialog image paths.
 * Convention: static/events/<eventId>.jpg is served as /events/<eventId>.jpg.
 * Add a file to static/events/ named by event id to show an image in the Black Swan modal.
 */
const EVENT_IMAGE_EXT = '.jpg';

export function getBlackSwanEventImagePath(eventId: string): string {
    return `/events/${eventId}${EVENT_IMAGE_EXT}`;
}
