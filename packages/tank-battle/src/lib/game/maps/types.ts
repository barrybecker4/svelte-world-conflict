export interface MapDefinition {
    id: string;
    name: string;
    description: string;
    /** 0 = open, 1 = destructible wall */
    grid: number[][];
    /** Spawn points in arena pixels; first N used for N players */
    spawns: Array<{ x: number; y: number; angle: number }>;
}
