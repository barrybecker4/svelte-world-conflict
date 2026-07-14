import type { PlacementTile } from '../types';

export interface HintPlay {
    word: string;
    score: number;
    placements: PlacementTile[];
}
