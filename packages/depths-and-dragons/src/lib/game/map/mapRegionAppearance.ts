import type { MapRegionAppearance } from '../types';

const CIRCLE_PATTERN =
    /\b(?:circular|round|domed?|rotunda|amphitheater|amphitheatre|ring-shaped|spherical)\b/i;
const CAVERN_PATTERN =
    /\b(?:irregular|winding|natural\s+cave|grotto|rough-hewn|uneven\s+cavern|jagged\s+cave)\b/i;
const OUTDOOR_PATTERN =
    /\b(?:field|meadow|glade|clearing|sunlit|sunlight|open\s+sky|outdoors?|under\s+open\s+sky|grassy|pasture|heath)\b/i;

export function inferRegionAppearanceFromText(text: string): MapRegionAppearance | undefined {
    if (!text.trim()) return undefined;
    if (CIRCLE_PATTERN.test(text)) return 'circle';
    if (CAVERN_PATTERN.test(text)) return 'cavern';
    if (OUTDOOR_PATTERN.test(text)) return 'outdoor';
    return undefined;
}

export function regionAppearanceForDiscover(
    label: string,
    text: string,
    explicit?: MapRegionAppearance
): MapRegionAppearance {
    if (explicit) return explicit;
    const fromText = inferRegionAppearanceFromText(`${label}\n${text}`);
    return fromText ?? 'dungeon';
}
