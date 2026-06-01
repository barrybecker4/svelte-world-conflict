import type { ChatMessage, GameRecord, Scenario } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/playerBeatPlan';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { LLMProvider, RagSnippet } from '../llm/index';
import type { ImageProvider } from '../image/index';
import type { RagService } from '../rag/index';
import type { DndWorkerEnv } from '../env';
import type {
    applyPartyLayoutFromPlan,
    validateAndResolveMovement
} from '@dnd/game-core/turn/applyPlayerBeatPlan';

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

export type DmTurnState = {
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
    blueprintMode: boolean;
    beatPlan: PlayerBeatPlan;
    partyResult: PartyLayoutResult;
    movementResolution: MovementResolution;
    validatedMovement: MovementResolution['resolution'];
    movementAlreadyApplied: boolean;
    rules: RagSnippet[];
    lore: RagSnippet[];
    resolvedRolls: ResolvedRoll[];
    /** Sheet keys → HP before this turn mutates sheets (for authoritative damage apply). */
    hpAtTurnStart: Record<string, number>;
    narrative: string;
    imagePrompt: string | null;
};
