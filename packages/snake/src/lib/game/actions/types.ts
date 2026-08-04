export type SnakeAction =
    | { type: 'turn'; slotIndex: number; direction: -1 | 1; atTick?: number }
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number; atTick?: number }
    | { type: 'idleTimeout'; atTick?: number };
