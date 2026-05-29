import type { BlueprintEntityKind } from '../types';

export const TILE_PX = 10;

export const FLOOR_FILL = '#3d3428';
export const FLOOR_STROKE = '#2a231c';
export const OUTDOOR_FLOOR_FILL = '#4a5c32';
export const OUTDOOR_FLOOR_STROKE = '#354726';
export const OUTDOOR_FLOOR_SCORCHED = '#5c4a2e';
export const OUTDOOR_WALL_FILL = '#2a4030';
export const CAVERN_FLOOR_FILL = '#4a3f32';
export const CAVERN_FLOOR_STROKE = '#352c24';
export const WALL_FILL = '#1c1917';
export const WALL_STROKE = '#57534e';
export const DOOR_CLOSED_FILL = '#92400e';
export const DOOR_CLOSED_STROKE = '#fcd34d';
export const DOOR_OPEN_FILL = '#44403c';
export const DOOR_OPEN_STROKE = '#a8a29e';
export const VOID_FILL = '#0c0a09';
export const FOG_FILL = '#0c0a09';
/** Canvas backdrop behind tiles — matches fog/void so unexplored margins blend in. */
export const MAP_BACKDROP_FILL = '#0c0a09';
export const CREATURE_FILL = '#b91c1c';
export const CREATURE_STROKE = '#fecaca';
export const TREE_FILL = '#166534';
export const TREE_STROKE = '#86efac';
export const STAIRS_FILL = '#78716c';
export const STAIRS_STROKE = '#d6d3d1';

export const ENTITY_COLORS: Partial<Record<BlueprintEntityKind, { fill: string; stroke: string }>> = {
    treasure: { fill: '#ca8a04', stroke: '#fef08a' },
    trap: { fill: '#7c2d12', stroke: '#fdba74' },
    puzzle: { fill: '#4338ca', stroke: '#c7d2fe' },
    secretDoor: { fill: '#57534e', stroke: '#d6d3d1' },
    structure: { fill: '#78716c', stroke: '#e7e5e4' }
};
