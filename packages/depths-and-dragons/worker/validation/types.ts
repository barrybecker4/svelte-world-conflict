import type { MovementIntent, PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { MovementResolutionSource } from '@dnd/game-core/turn/apply/applyPlayerBeatPlan';
import type { CharacterSheet, GameRecord } from '@dnd/game-core/types';
import type { GameDifficulty } from '@dnd/game-core/game/difficulty';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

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
