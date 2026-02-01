/**
 * Types for move detection (comparing game states)
 */

/**
 * Represents a detected move from comparing game states
 */
export interface DetectedMove {
    type: 'conquest' | 'movement' | 'recruitment' | 'upgrade' | 'failed_attack';
    regionIndex: number;
    newOwner?: number;
    oldOwner?: number;
    soldierCount?: number;
    oldCount?: number;
    newCount?: number;
    sourceRegion?: number;
    attackSequence?: any[];
    previousGameState?: any;
    finalGameState?: any;
    regions?: any[];
    targetRegion?: number;
}

/** Region that lost soldiers (potential movement source) */
export interface RegionLoss {
    regionIndex: number;
    loss: number;
    owner: number;
}

/** Region that gained soldiers (potential movement target) */
export interface RegionGain {
    regionIndex: number;
    gain: number;
    wasConquest: boolean;
    newOwner: number;
    oldOwner?: number;
}
