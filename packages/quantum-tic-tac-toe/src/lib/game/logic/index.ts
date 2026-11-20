/** Public game rules API; implementation lives in this directory. */

export { IllegalSpookyMoveError } from './errors';
export { WIN_LINES } from './boardConstants';
export { emptyCell, createInitialState } from './cellState';
export {
    activeMoveEndpoints,
    playerForMoveId,
    findCycleClosingNewEdge,
    findParallelEdgeCycle,
    collapseCycleMoveIds,
    listLoopClosingSecondCells,
    twoClassicalOpenCells,
    type CycleInfo
} from './spookyGraph';
export { propagateFullCollapse } from './collapse';
export { getWinningLineClassical } from './terminal';
export {
    applySpookyMove,
    applyCollapseChoice,
    listLegalSpookyMoves,
    listLegalCollapseChoices,
    resolveStalemateWhenNoLegalSpooky
} from './gameMoves';
