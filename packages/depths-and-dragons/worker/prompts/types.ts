import type { RagSnippet } from '../llm';
import type { PlayerMovementResolution } from '@dnd/game-core/level/resolvePlayerMovement';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { GameDifficulty } from '@dnd/game-core/game/difficulty';

export interface DmPromptContext {
    threadId: string;
    presentSlots: number[];
    recentPlayerSlots?: number[];
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    lore?: RagSnippet[];
    validatedMovement?: PlayerMovementResolution;
    movementClientIntentIgnored?: boolean;
    beatPlan?: PlayerBeatPlan;
    resolvedRolls?: ResolvedRoll[];
}

export interface BookkeepingPromptContext {
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    blueprintMode?: boolean;
    difficulty?: GameDifficulty;
}

export interface SheetSyncPromptContext {
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
}
