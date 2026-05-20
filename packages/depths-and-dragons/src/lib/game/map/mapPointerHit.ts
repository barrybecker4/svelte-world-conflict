import type { MapViewForSlot } from './explorationMap';
import type { MapLandmarkKind } from '../types';

const LANDMARK_LABELS: Record<MapLandmarkKind, string> = {
    tree: 'Twisted tree',
    stairs: 'Stone stairs',
    ravine: 'Ravine or chasm',
    water: 'Water'
};

export interface MapHoverHit {
    text: string;
}

function distSq(ax: number, ay: number, bx: number, by: number): number {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy;
}

function spreadPlayerMarkers(
    markers: MapViewForSlot['playerTilePositions']
): MapViewForSlot['playerTilePositions'] {
    const byLocation = new Map<string, typeof markers>();
    for (const p of markers) {
        const key = `${Math.round(p.x)}:${Math.round(p.y)}`;
        const list = byLocation.get(key) ?? [];
        list.push(p);
        byLocation.set(key, list);
    }
    const out: typeof markers = [];
    for (const group of byLocation.values()) {
        group.forEach((p, i) => {
            const spread = (i - (group.length - 1) / 2) * 0.4;
            out.push({ ...p, x: p.x + spread, y: p.y });
        });
    }
    return out;
}

export function hitTestMapPointer(
    tx: number,
    ty: number,
    view: MapViewForSlot,
    locationLabels: Map<string, string>,
    occupantsByLocation: Map<string, string[]>
): MapHoverHit | null {
    const players = spreadPlayerMarkers(view.playerTilePositions);
    const playerRadius = 0.55;
    for (const p of players) {
        if (distSq(tx, ty, p.x, p.y) <= playerRadius * playerRadius) {
            const suffix = p.isSelf ? ' (you)' : '';
            return { text: `${p.name}${suffix}` };
        }
    }

    const creatureRadius = 0.5;
    for (const c of view.creatureMarkers) {
        if (distSq(tx, ty, c.x, c.y) <= creatureRadius * creatureRadius) {
            const count = c.count > 1 ? ` ×${c.count}` : '';
            return { text: `${c.label}${count}` };
        }
    }

    for (const d of view.doorMarkers) {
        if (Math.abs(tx - d.x) <= 0.55 && Math.abs(ty - d.y) <= 0.55) {
            return { text: d.open ? 'Open door' : 'Closed door' };
        }
    }

    for (const lm of view.landmarkMarkers) {
        const r = lm.kind === 'stairs' ? 0.55 : 0.65;
        if (distSq(tx, ty, lm.x, lm.y) <= r * r) {
            return { text: LANDMARK_LABELS[lm.kind] };
        }
    }

    for (const [locId, region] of Object.entries(view.regions)) {
        if (tx >= region.x && tx < region.x + region.w && ty >= region.y && ty < region.y + region.h) {
            const label = locationLabels.get(locId) ?? locId;
            const here = occupantsByLocation.get(locId);
            if (here?.length) {
                return { text: `${label}\n${here.join(', ')}` };
            }
            return { text: label };
        }
    }

    return null;
}
