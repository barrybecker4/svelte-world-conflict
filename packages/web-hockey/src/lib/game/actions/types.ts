export type WebHockeyAction =
    | {
          type: 'malletSample';
          slotIndex: number;
          x: number;
          y: number;
          vx: number;
          vy: number;
      }
    | { type: 'tickFrame' }
    | { type: 'resign'; slotIndex: number }
    | { type: 'idleTimeout' };
