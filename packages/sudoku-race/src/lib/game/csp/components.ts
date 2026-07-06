import type { GridSize } from '../constants';
import { type BaseSize, cellKey, edgeLength, gridSizeToBaseSize } from '../grid/keys';
import type { GridComponents } from './types';

function digitsFor(baseSize: BaseSize): number[] {
    const n = edgeLength(baseSize);
    return Array.from({ length: n }, (_, i) => i + 1);
}

function createComponents(baseSize: BaseSize): GridComponents {
    const len = edgeLength(baseSize);
    const units: string[][] = [];

    for (let r = 0; r < len; r++) {
        const unit: string[] = [];
        for (let c = 0; c < len; c++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }

    for (let c = 0; c < len; c++) {
        const unit: string[] = [];
        for (let r = 0; r < len; r++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }

    for (let boxRow = 0; boxRow < baseSize; boxRow++) {
        for (let boxCol = 0; boxCol < baseSize; boxCol++) {
            const unit: string[] = [];
            for (let r = 0; r < baseSize; r++) {
                for (let c = 0; c < baseSize; c++) {
                    unit.push(cellKey(boxRow * baseSize + r, boxCol * baseSize + c));
                }
            }
            units.push(unit);
        }
    }

    const allCells: string[] = [];
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            allCells.push(cellKey(r, c));
        }
    }

    const peers: Record<string, Set<string>> = {};
    for (const s of allCells) {
        peers[s] = new Set<string>();
        for (const u of units) {
            if (u.includes(s)) {
                for (const other of u) {
                    if (other !== s) peers[s]!.add(other);
                }
            }
        }
    }

    return {
        baseSize,
        edgeLength: len,
        digits: digitsFor(baseSize),
        units,
        peers,
        allCells
    };
}

const COMPONENTS_CACHE: Record<BaseSize, GridComponents> = {
    2: createComponents(2),
    3: createComponents(3),
    4: createComponents(4)
};

export function getComponents(baseSize: BaseSize): GridComponents {
    return COMPONENTS_CACHE[baseSize];
}

export function getComponentsForGridSize(gridSize: GridSize): GridComponents {
    return getComponents(gridSizeToBaseSize(gridSize));
}
