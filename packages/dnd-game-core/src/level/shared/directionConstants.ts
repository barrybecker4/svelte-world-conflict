import type { MapDirection } from '../../map/directions/mapDirections';

export const OPPOSITE: Record<MapDirection, MapDirection> = {
    n: 's',
    s: 'n',
    e: 'w',
    w: 'e'
};

export const DIR_VECTOR: Record<MapDirection, { dx: number; dy: number }> = {
    n: { dx: 0, dy: -1 },
    s: { dx: 0, dy: 1 },
    e: { dx: 1, dy: 0 },
    w: { dx: -1, dy: 0 }
};
