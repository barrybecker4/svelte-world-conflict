export type BaseSize = 2 | 3 | 4;
export type GridSize = 4 | 9 | 16;

export type CellKey = string;
export type ValuesMap = Record<CellKey, Set<number>>;

export interface GridComponents {
    baseSize: BaseSize;
    edgeLength: number;
    digits: number[];
    units: CellKey[][];
    peers: Record<CellKey, Set<CellKey>>;
    allCells: CellKey[];
}

export function gridSizeToBaseSize(gridSize: GridSize): BaseSize {
    return Math.sqrt(gridSize) as BaseSize;
}

export function baseSizeToGridSize(baseSize: BaseSize): GridSize {
    return (baseSize * baseSize) as GridSize;
}

export function edgeLength(baseSize: BaseSize): number {
    return baseSize * baseSize;
}

export function digitsFor(baseSize: BaseSize): number[] {
    const n = edgeLength(baseSize);
    return Array.from({ length: n }, (_, i) => i + 1);
}

export function cellKey(row: number, col: number): CellKey {
    return `${row},${col}`;
}

export function parseCellKey(key: CellKey): [number, number] {
    const [r, c] = key.split(',').map(Number);
    return [r!, c!];
}

export function createEmptyGrid(gridSize: GridSize): number[][] {
    const len = gridSize;
    return Array.from({ length: len }, () => Array.from({ length: len }, () => 0));
}

export function cloneGrid(grid: number[][]): number[][] {
    return grid.map(row => [...row]);
}

export function createComponents(baseSize: BaseSize): GridComponents {
    const len = edgeLength(baseSize);
    const units: CellKey[][] = [];

    for (let r = 0; r < len; r++) {
        const unit: CellKey[] = [];
        for (let c = 0; c < len; c++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }

    for (let c = 0; c < len; c++) {
        const unit: CellKey[] = [];
        for (let r = 0; r < len; r++) {
            unit.push(cellKey(r, c));
        }
        units.push(unit);
    }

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

    const allCells: CellKey[] = [];
    for (let r = 0; r < len; r++) {
        for (let c = 0; c < len; c++) {
            allCells.push(cellKey(r, c));
        }
    }

    const peers: Record<CellKey, Set<CellKey>> = {};
    for (const s of allCells) {
        peers[s] = new Set<CellKey>();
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

export function gridFromValuesMap(values: ValuesMap, comps: GridComponents): number[][] {
    const grid = createEmptyGrid(baseSizeToGridSize(comps.baseSize));
    for (const key of comps.allCells) {
        const candidates = values[key];
        if (candidates && candidates.size === 1) {
            const [r, c] = parseCellKey(key);
            grid[r]![c] = [...candidates][0]!;
        }
    }
    return grid;
}

export function initialValuesMap(comps: GridComponents): ValuesMap {
    const values: ValuesMap = {};
    for (const key of comps.allCells) {
        values[key] = new Set(comps.digits);
    }
    return values;
}

export function valuesMapFromGrid(grid: number[][], comps: GridComponents): ValuesMap | null {
    let values = initialValuesMap(comps);
    for (let r = 0; r < comps.edgeLength; r++) {
        for (let c = 0; c < comps.edgeLength; c++) {
            const v = grid[r]![c]!;
            if (v !== 0) {
                const next = assign(comps, cellKey(r, c), v, values);
                if (!next) return null;
                values = next;
            }
        }
    }
    return values;
}

export function assign(
    comps: GridComponents,
    key: CellKey,
    value: number,
    values: ValuesMap
): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return null;
    const next: ValuesMap = { ...values, [key]: new Set([value]) };
    for (const peer of comps.peers[key]!) {
        const eliminated = eliminate(comps, peer, value, next);
        if (!eliminated) return null;
        Object.assign(next, eliminated);
    }
    return next;
}

export function eliminate(
    comps: GridComponents,
    key: CellKey,
    value: number,
    values: ValuesMap
): ValuesMap | null {
    const candidates = values[key];
    if (!candidates?.has(value)) return values;
    const remaining = new Set(candidates);
    remaining.delete(value);
    if (remaining.size === 0) return null;

    const next: ValuesMap = { ...values, [key]: remaining };

    if (remaining.size === 1) {
        const sole = [...remaining][0]!;
        for (const peer of comps.peers[key]!) {
            const eliminated = eliminate(comps, peer, sole, next);
            if (!eliminated) return null;
            Object.assign(next, eliminated);
        }
    }

    for (const unit of comps.units) {
        if (!unit.includes(key)) continue;
        const places = unit.filter(u => values[u]?.has(value));
        if (places.length === 0) return null;
        if (places.length === 1) {
            const place = places[0]!;
            const placeCandidates = next[place];
            if (placeCandidates && placeCandidates.size > 1) {
                const assigned = assign(comps, place, value, next);
                if (!assigned) return null;
                Object.assign(next, assigned);
            }
        }
    }

    return next;
}
