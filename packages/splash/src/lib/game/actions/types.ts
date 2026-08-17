import type { PaintMode } from '$lib/game/constants/gameConstants';

export type SplashAction =
    | {
          type: 'tickFrame';
          soupB64?: string;
          occupancyB64?: string;
          particleCount?: number;
          stealByColor?: number[];
          ownDrainedByColor?: number[];
          powerBySlot?: number[];
          phase?: 'countdown' | 'playing' | 'finished';
          winnerSlotIndices?: number[];
      }
    | { type: 'paint'; slotIndex: number; mode: PaintMode; cells: number[] }
    | { type: 'setPaintMode'; slotIndex: number; mode: PaintMode }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };

export function isPaintMode(v: unknown): v is PaintMode {
    return v === 'build' || v === 'destroy';
}
