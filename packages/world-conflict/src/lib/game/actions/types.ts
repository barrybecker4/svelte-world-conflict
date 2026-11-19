import type { AttackEvent } from '#lib/game/mechanics/AttackSequenceGenerator.js';

/** Wire-safe presentation metadata (not persisted in KV game state). */
export interface ArmyMovePresentation {
    attackSequence?: AttackEvent[];
}

export type WorldConflictAction =
    | {
          type: 'armyMove';
          slotIndex: number;
          source: number;
          destination: number;
          count: number;
          presentation?: ArmyMovePresentation;
      }
    | {
          type: 'build';
          slotIndex: number;
          regionIndex: number;
          upgradeIndex: number;
      }
    | {
          type: 'endTurn';
          slotIndex: number;
      };
