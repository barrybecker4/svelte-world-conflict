export type SnakeAction =
    | { type: 'turn'; slotIndex: number; direction: -1 | 1 }
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };
