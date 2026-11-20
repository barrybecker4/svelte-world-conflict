export type RotateDirection = 'left' | 'straight' | 'right';
export type ShiftEnergyDirection = 'none' | 'toWeapon' | 'toShield';

export type SpaceWarAction =
    | { type: 'rotate'; slotIndex: number; direction: RotateDirection }
    | { type: 'thrust'; slotIndex: number; active: boolean }
    | { type: 'cloak'; slotIndex: number; active: boolean }
    | { type: 'shiftEnergy'; slotIndex: number; direction: ShiftEnergyDirection }
    | { type: 'firePhaser'; slotIndex: number }
    | { type: 'firePhoton'; slotIndex: number }
    | { type: 'hyperspace'; slotIndex: number }
    | { type: 'tickFrame'; nowMs?: number }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };
