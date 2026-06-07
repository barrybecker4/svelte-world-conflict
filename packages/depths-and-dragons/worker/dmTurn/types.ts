import type { ChatMessage, GameRecord, Scenario } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { LLMProvider, RagSnippet } from '../llm';
import type { ImageProvider } from '../image';
import type { RagService } from '../rag';
import type { DndWorkerEnv } from '../env';
import type {
    applyPartyLayoutFromPlan,
    validateAndResolveMovement
} from '@dnd/game-core/turn/apply/applyPlayerBeatPlan';

export type DmTurnHost = {
    env: DndWorkerEnv;
    broadcastToThread: (
        gameId: string,
        threadId: string,
        message: unknown,
        game?: GameRecord
    ) => void;
    broadcastGameUpdate: (
        gameId: string,
        game: GameRecord,
        envelope: Record<string, unknown>
    ) => void;
    broadcastToGame: (gameId: string, message: unknown, game?: GameRecord) => void;
    rememberGame: (game: GameRecord) => void;
    runDmTurn: (
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[],
        preloaded?: GameRecord
    ) => Promise<void>;
};

export type MovementResolution = ReturnType<typeof validateAndResolveMovement>;
export type PartyLayoutResult = ReturnType<typeof applyPartyLayoutFromPlan>;

/** Immutable turn context: ids, game aggregate, injected services, flags. */
export type DmTurnCtx = {
    gameId: string;
    threadId: string;
    game: GameRecord;
    userBatch: ChatMessage[];
    host: DmTurnHost;
    turnStarted: number;
    historyThreadIds: string[];
    scenario: Scenario | undefined;
    provider: LLMProvider;
    ragService: RagService;
    imageProvider: ImageProvider;
    presentSlots: number[];
    oocOnlyBeat: boolean;
    oocKnowledgeBeat: boolean;
    blueprintMode: boolean;
    /** Sheet keys → HP before this turn mutates sheets (for authoritative damage apply). */
    hpAtTurnStart: Record<string, number>;
};

export type BeatPlanDone = { done: true };

export type BeatPlanReady = {
    done: false;
    threadId: string;
    beatPlan: PlayerBeatPlan;
    partyResult: PartyLayoutResult;
};

export type BeatPlanPhaseResult = BeatPlanDone | BeatPlanReady;

export type MovementPhaseResult = {
    beatPlan: PlayerBeatPlan;
    movementResolution: MovementResolution;
    validatedMovement: MovementResolution['resolution'];
    movementAlreadyApplied: boolean;
    resolvedRolls: ResolvedRoll[];
    rules: RagSnippet[];
    lore: RagSnippet[];
};

export type NarrativePhaseResult = {
    narrative: string;
    imagePrompt: string | null;
};
