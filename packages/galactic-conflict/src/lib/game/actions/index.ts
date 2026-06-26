export type { AdvanceSimulationPresentation, GalacticConflictAction } from './types';
export { reduceGalacticConflict, toWireAction, type ReduceGalacticConflictResult } from './reduce';
export { stateForPersistence } from './stateForPersistence';
export { applyBuildShips, applyResign, applySendArmada } from './commands';
