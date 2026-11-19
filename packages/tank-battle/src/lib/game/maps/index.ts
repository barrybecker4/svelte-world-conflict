import { ARENA_CLASSIC } from './arena-classic';
import { ARENA_CROSS } from './arena-cross';
import { ARENA_OPEN } from './arena-open';
import type { MapDefinition } from './types';
import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { WallSegment } from '#lib/game/entities/gameTypes.js';

export const MAP_DEFINITIONS: MapDefinition[] = [ARENA_CLASSIC, ARENA_CROSS, ARENA_OPEN];

export function getMapById(mapId: string): MapDefinition {
    const map = MAP_DEFINITIONS.find(m => m.id === mapId);
    if (!map) {
        return ARENA_CLASSIC;
    }
    return map;
}

export function buildWallsFromMap(map: MapDefinition): WallSegment[] {
    const tileSize = TANK_BATTLE_CONSTANTS.TILE_SIZE;
    const subTiles = TANK_BATTLE_CONSTANTS.WALL_SUBTILES;
    const subSize = tileSize / subTiles;
    const walls: WallSegment[] = [];
    let id = 0;

    for (let row = 0; row < map.grid.length; row++) {
        for (let col = 0; col < map.grid[row]!.length; col++) {
            if (map.grid[row]![col] !== 1) continue;

            const baseX = col * tileSize;
            const baseY = row * tileSize;

            for (let subRow = 0; subRow < subTiles; subRow++) {
                for (let subCol = 0; subCol < subTiles; subCol++) {
                    walls.push({
                        id: `wall-${id++}`,
                        x: baseX + subCol * subSize,
                        y: baseY + subRow * subSize,
                        width: subSize,
                        height: subSize,
                        health: TANK_BATTLE_CONSTANTS.WALL_MAX_HP,
                        maxHealth: TANK_BATTLE_CONSTANTS.WALL_MAX_HP,
                        destroyed: false
                    });
                }
            }
        }
    }

    return walls;
}

export function getArenaDimensions(map: MapDefinition): { width: number; height: number } {
    const tileSize = TANK_BATTLE_CONSTANTS.TILE_SIZE;
    return {
        width: map.grid[0]!.length * tileSize,
        height: map.grid.length * tileSize
    };
}
