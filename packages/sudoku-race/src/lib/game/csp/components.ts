import type { GridSize } from '../constants';
import { type BaseSize, type CellKey, cellKey, edgeLength, gridSizeToBaseSize } from '../grid/keys';
import type { GridComponents } from './types';

function digitsFor(baseSize: BaseSize): number[] {
    const n = edgeLength(baseSize);
    return Array.from({ length: n }, (_, i) => i + 1);
}

function rowUnits(len: number): CellKey[][] {
    const units: CellKey[][] = [];
    for (let r = 0; r < len; r++) {
        const unit: CellKey[] = [];
        for (let c = 0; c < len; c++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }
    return units;
}

function colUnits(len: number): CellKey[][] {
    const units: CellKey[][] = [];
    for (let c = 0; c < len; c++) {
        const unit: CellKey[] = [];
        for (let r = 0; r < len; r++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }
    return units;
}

function boxUnits(baseSize: BaseSize): CellKey[][] {
    const units: CellKey[][] = [];
    for (let boxRow = 0; boxRow < baseSize; boxRow++) {
        for (let boxCol = 0; boxCol < baseSize; boxCol++) {
            const unit: CellKey[] = [];
            for (let r = 0; r < baseSize; r++) {
                for (let c = 0; c < baseSize; c++) {
                    unit.push(cellKey(boxRow * baseSize + r, boxCol * baseSize + c));
                }
            }
            units.push(unit);
        }
    }
    return units;
}

function allCellKeys(len: number): CellKey[] {
    const cells: CellKey[] = [];
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            cells.push(cellKey(r, c));
        }
    }
    return cells;
}

function unitsByCellFromUnits(allCells: CellKey[], units: CellKey[][]): Record<CellKey, CellKey[][]> {
    const map: Record<CellKey, CellKey[][]> = {};
    for (const cell of allCells) {
        map[cell] = units.filter(unit => unit.includes(cell));
    }
    return map;
}

function peersFromUnits(allCells: CellKey[], unitsByCell: Record<CellKey, CellKey[][]>): Record<CellKey, Set<CellKey>> {
    const peers: Record<CellKey, Set<CellKey>> = {};
    for (const cell of allCells) {
        const peerSet = new Set<CellKey>();
        for (const unit of unitsByCell[cell]!) {
            for (const other of unit) {
                if (other !== cell) peerSet.add(other);
            }
        }
        peers[cell] = peerSet;
    }
    return peers;
}

function createComponents(baseSize: BaseSize): GridComponents {
    const len = edgeLength(baseSize);
    const units = [...rowUnits(len), ...colUnits(len), ...boxUnits(baseSize)];
    const allCells = allCellKeys(len);
    const unitsByCell = unitsByCellFromUnits(allCells, units);
    return {
        baseSize,
        edgeLength: len,
        digits: digitsFor(baseSize),
        units,
        unitsByCell,
        peers: peersFromUnits(allCells, unitsByCell),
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
