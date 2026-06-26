import type { TankInput } from '$lib/game/entities/gameTypes';

export type TankBattleAction =
    | {
          type: 'tickFrame';
          tick: number;
          inputs: Array<{ slotIndex: number; input: TankInput }>;
      }
    | { type: 'resign'; slotIndex: number };
