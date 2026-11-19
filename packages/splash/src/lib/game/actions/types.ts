import type { PaintMode } from '#lib/game/constants/gameConstants.js';
import type { SfxEvent } from '#lib/game/entities/gameTypes.js';

export type SplashAction =
    | {
          type: 'tickFrame';
          soupB64?: string;
          occupancyB64?: string;
          particleCount?: number;
          stealByColor?: number[];
          ownDrainedByColor?: number[];
          powerBySlot?: number[];
          /** Parallel to `players` order: seat paint cursors (incl. AI). */
          paintIndicators?: Array<{
              cell: number;
              mode: PaintMode;
              active: boolean;
          }>;
          phase?: 'countdown' | 'playing' | 'finished';
          matchStartedAt?: number | null;
          matchEndsAt?: number | null;
          winnerSlotIndices?: number[];
          /** Host-authored fluid SFX cues for this tick. */
          sfxEvents?: SfxEvent[];
      }
    | { type: 'paint'; slotIndex: number; mode: PaintMode; cells: number[] }
    | { type: 'setPaintMode'; slotIndex: number; mode: PaintMode }
    | {
          type: 'setPaintIndicator';
          slotIndex: number;
          mode: PaintMode;
          cell: number;
          active: boolean;
      }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };

export function isPaintMode(v: unknown): v is PaintMode {
    return v === 'build' || v === 'destroy';
}
