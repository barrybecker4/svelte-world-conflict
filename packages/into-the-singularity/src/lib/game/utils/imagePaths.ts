/**
 * Shared helper for static image paths.
 * Convention: static/<dir>/<id><ext> is served as /<dir>/<id><ext>.
 */

const DEFAULT_EXT = '.jpg';

export function getStaticImagePath(dir: string, id: string, ext = DEFAULT_EXT): string {
    return `/${dir}/${id}${ext}`;
}
