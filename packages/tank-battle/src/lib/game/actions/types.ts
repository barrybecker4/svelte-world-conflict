export type SteerDirection = 'left' | 'straight' | 'right';
export type ThrustDirection = 'forwards' | 'parked' | 'backwards';

export type TankBattleAction =
    | { type: 'steer'; slotIndex: number; direction: SteerDirection }
    | { type: 'thrust'; slotIndex: number; direction: ThrustDirection }
    | { type: 'fire'; slotIndex: number }
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };
