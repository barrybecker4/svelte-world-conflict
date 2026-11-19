import type {
    BattleReplay,
    ConquestEvent,
    PlayerEliminationEvent,
    ReinforcementEvent
} from '#lib/game/entities/gameTypes.js';

/** Wire-safe presentation metadata (not persisted in KV game state). */
export interface AdvanceSimulationPresentation {
    battleReplays?: BattleReplay[];
    reinforcementEvents?: ReinforcementEvent[];
    conquestEvents?: ConquestEvent[];
    eliminationEvents?: PlayerEliminationEvent[];
}

export type GalacticConflictAction =
    | {
          type: 'sendArmada';
          slotIndex: number;
          sourcePlanetId: number;
          destinationPlanetId: number;
          shipCount: number;
          armadaId: string;
          departureTime: number;
      }
    | {
          type: 'buildShips';
          slotIndex: number;
          planetId: number;
          shipCount: number;
      }
    | {
          type: 'resign';
          slotIndex: number;
      }
    | {
          type: 'advanceSimulation';
          atTime: number;
          presentation?: AdvanceSimulationPresentation;
      };
