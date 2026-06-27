export type {
    ApplyGalactopolyResult,
    GalactopolyAction,
    GalactopolyActionPresentation,
    GalactopolyWireAction
} from './types';
export { reduceGalactopoly, toWireAction, type ReduceGalactopolyResult } from './reduce';
export { stateForPersistence } from './stateForPersistence';
export { applyGalactopolyAction } from './commands/index';
