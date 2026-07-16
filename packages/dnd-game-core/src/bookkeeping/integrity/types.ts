import type { MovementIntent, PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import type { MovementResolutionSource } from '../../turn/apply/applyPlayerBeatPlan';
import type { CharacterSheet, ChatMessage, GameRecord } from '../../types';
import type { GameDifficulty } from '../../game/difficulty';
import type { ResolvedRoll } from '../../dice/resolveRolls';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

/** Soft-validate input; prefer BookkeepingIntegrityContext via softValidateBookkeepingDiff. */
export interface BookkeepingValidationContext {
    sheets?: Record<string, CharacterSheet>;
    beatPlan?: PlayerBeatPlan;
    game?: GameRecord;
    anchorSlot?: number;
    clientMovementIntent?: MovementIntent;
    movementSource?: MovementResolutionSource;
    regroupAlreadyApplied?: boolean;
    partyGroupCount?: number;
    difficulty?: GameDifficulty;
    resolvedRolls?: ResolvedRoll[];
    oocOnlyBeat?: boolean;
    skipSheetDeltaChecks?: boolean;
}

export interface BuildBookkeepingIntegrityContextInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    resolvedRolls?: ResolvedRoll[];
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    movementSource?: MovementResolutionSource;
    regroupAlreadyApplied?: boolean;
    partyGroupCount?: number;
    difficulty?: GameDifficulty;
    skipSheetDeltaChecks?: boolean;
}

export interface BookkeepingIntegrityContext {
    game: GameRecord;
    /** Beat plan with client movement merged when applicable. */
    beatPlan: PlayerBeatPlan;
    sheets: Record<string, CharacterSheet>;
    presentSlots: number[];
    anchorSlot: number | undefined;
    clientMovementIntent: MovementIntent | undefined;
    movementSource: MovementResolutionSource | undefined;
    regroupAlreadyApplied: boolean;
    partyGroupCount: number;
    difficulty: GameDifficulty;
    resolvedRolls: ResolvedRoll[];
    oocOnlyBeat: boolean;
    oocKnowledgeBeat: boolean;
    skipSheetDeltaChecks: boolean;
}
