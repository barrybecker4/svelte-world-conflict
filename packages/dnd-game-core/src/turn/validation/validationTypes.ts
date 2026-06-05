import type { GameDifficulty } from '../../game/types';
import type { ChatMessage } from '../../types';

export interface BeatPlanValidationWarning {
    code: string;
    message: string;
}

export interface BeatPlanValidationOptions {
    difficulty?: GameDifficulty;
    userBatch?: ChatMessage[];
}
