export type { BaseSize, CellKey } from './grid/keys';
export {
    baseSizeToGridSize,
    cellKey,
    edgeLength,
    gridSizeToBaseSize,
    parseCellKey,
    slotKey
} from './grid/keys';
export { cloneGrid, countNonZeroCells, createEmptyGrid } from './grid/grid';
export type { GridComponents, ValuesMap } from './csp/types';
export { getComponents, getComponentsForGridSize } from './csp/components';
export { assign, eliminate } from './csp/propagation';
export { findMrvCell, isFullyAssigned } from './csp/mrv';
export { gridFromValuesMap, initialValuesMap, valuesMapFromGrid } from './csp/values';

// Backward-compatible alias used by generator
export { countNonZeroCells as countGivens } from './grid/grid';
