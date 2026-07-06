import type { BaseSize, CellKey } from '../grid/keys';

export type ValuesMap = Record<CellKey, Set<number>>;

export interface GridComponents {
    baseSize: BaseSize;
    edgeLength: number;
    digits: number[];
    units: CellKey[][];
    peers: Record<CellKey, Set<CellKey>>;
    allCells: CellKey[];
}
