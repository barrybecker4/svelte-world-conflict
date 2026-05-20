import type { MapGrid, MapLandmark, MapLandmarkKind, MapRegion } from '../types';
import { TILE_FLOOR, TILE_VOID, getTile, setTile } from './explorationMapGrid';

const RAVINE_PATTERN = /\bravine\b|\bchasm\b|\bcrevasse\b/i;
const TREE_PATTERN =
    /\b(?:twisted|massive|ancient|gnarled|huge|great)\s+tree\b|\btree\s+dominat|\bdominated\s+by\s+(?:a\s+)?(?:massive|twisted|ancient)?\s*tree\b|\bmassive,?\s+twisted\s+tree\b/i;
const WATER_PATTERN = /\b(?:pool|stream|river|brook|creek|underground\s+lake)\b/i;
const STAIRS_PATTERN = /\b(?:stairs|stairwell|staircase)\b/i;

export function inferLandmarksFromText(text: string): MapLandmark[] {
    const lower = text.toLowerCase();
    const landmarks: MapLandmark[] = [];
    const seen = new Set<MapLandmarkKind>();

    if (RAVINE_PATTERN.test(lower) && !seen.has('ravine')) {
        seen.add('ravine');
        let orientation: 'ns' | 'ew' = 'ns';
        if (/\b(?:runs?|stretch(?:es|ing)?|span(?:s|ning)?)\s+(?:from\s+)?east\s+to\s+west\b/.test(lower)) {
            orientation = 'ew';
        } else if (/\b(?:runs?|stretch(?:es|ing)?|span(?:s|ning)?)\s+(?:from\s+)?west\s+to\s+east\b/.test(lower)) {
            orientation = 'ew';
        } else if (/\b(?:runs?|stretch(?:es|ing)?|span(?:s|ning)?)\s+(?:from\s+)?north\s+to\s+south\b/.test(lower)) {
            orientation = 'ns';
        }
        landmarks.push({ kind: 'ravine', orientation });
    }

    if (TREE_PATTERN.test(text) && !seen.has('tree')) {
        seen.add('tree');
        landmarks.push({ kind: 'tree' });
    }

    if (WATER_PATTERN.test(lower) && !seen.has('water')) {
        seen.add('water');
        let orientation: 'ns' | 'ew' | undefined;
        if (/\b(?:runs?|flows?)\s+(?:north|south)\b/.test(lower)) orientation = 'ns';
        if (/\b(?:runs?|flows?)\s+(?:east|west)\b/.test(lower)) orientation = 'ew';
        landmarks.push({ kind: 'water', orientation });
    }

    if (STAIRS_PATTERN.test(lower) && !seen.has('stairs') && /\b(?:worn|stone|spiral|narrow)\b/i.test(text)) {
        seen.add('stairs');
        landmarks.push({ kind: 'stairs' });
    }

    return landmarks;
}

export function mergeLandmarks(existing: MapLandmark[], add: MapLandmark[]): MapLandmark[] {
    const out = [...existing];
    for (const lm of add) {
        const idx = out.findIndex((e) => e.kind === lm.kind);
        if (idx >= 0) out[idx] = { ...out[idx]!, ...lm };
        else out.push(lm);
    }
    return out;
}

/** Carve chasms and similar features into an explored room region. */
export function carveLandmarksIntoRegion(grid: MapGrid, region: MapRegion, landmarks: MapLandmark[]): void {
    const cx = Math.floor(region.x + region.w / 2);
    const cy = Math.floor(region.y + region.h / 2);

    for (const lm of landmarks) {
        if (lm.kind === 'ravine' || lm.kind === 'water') {
            const orient = lm.orientation ?? 'ns';
            if (orient === 'ns') {
                for (let y = region.y + 1; y < region.y + region.h - 1; y++) {
                    carveChasmTile(grid, cx, y);
                    if (region.w >= 5) carveChasmTile(grid, cx + 1, y);
                }
            } else {
                for (let x = region.x + 1; x < region.x + region.w - 1; x++) {
                    carveChasmTile(grid, x, cy);
                    if (region.h >= 5) carveChasmTile(grid, x, cy + 1);
                }
            }
        }
    }
}

function carveChasmTile(grid: MapGrid, x: number, y: number): void {
    if (getTile(grid, x, y) === TILE_FLOOR) {
        setTile(grid, x, y, TILE_VOID);
    }
}

export function landmarkMarkerPosition(
    region: MapRegion,
    kind: MapLandmarkKind
): { x: number; y: number } {
    const c = { x: region.x + region.w / 2, y: region.y + region.h / 2 };
    if (kind === 'tree') {
        return { x: c.x, y: c.y - 0.5 };
    }
    if (kind === 'stairs') {
        return { x: c.x + 0.8, y: c.y + 0.8 };
    }
    return c;
}
