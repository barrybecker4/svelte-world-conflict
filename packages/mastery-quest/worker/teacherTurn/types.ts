import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import type { LLMProvider } from '../llm/types';
import type { MqWorkerEnv } from '../env';
import type { QueuedMessage } from '../session/types';

export type TurnHost = {
    env: MqWorkerEnv;
    broadcastToSlotAndObservers: (
        gameId: string,
        targetSlot: number,
        message: unknown,
        game: MasteryQuestGameRecord
    ) => void;
    broadcastToGame: (gameId: string, message: unknown) => void;
    broadcastGameUpdate: (
        gameId: string,
        game: MasteryQuestGameRecord,
        envelope: Record<string, unknown>
    ) => void;
    rememberGame: (game: MasteryQuestGameRecord) => void;
};

export type TeacherTurnCtx = {
    gameId: string;
    slotIndex: number;
    game: MasteryQuestGameRecord;
    messageBatch: QueuedMessage[];
    host: TurnHost;
    provider: LLMProvider;
    turnStarted: number;
};

export type EvaluationResult = {
    correct: boolean;
    masteryDelta: number;
    subSkillId: string;
    misconception?: string;
    triggerBroadcast: boolean;
    broadcastTopic?: string;
    nextSubSkillId?: string;
    shouldGenerateImage: boolean;
    imagePrompt?: string;
};
