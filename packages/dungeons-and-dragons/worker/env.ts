import type { GameRecord } from '../src/lib/game/types';

export interface DndWorkerEnv {
    DND_KV: KVNamespace;
    DND_SESSION: DurableObjectNamespace;
    AI: Ai;
    RULES_INDEX?: VectorizeIndex;
    LLM_PROVIDER?: string;
    EMBEDDING_PROVIDER?: string;
    SHARED_STATE_WORKER_URL?: string;
    ANTHROPIC_API_KEY?: string;
    OPENAI_API_KEY?: string;
    GEMINI_API_KEY?: string;
    SCENE_IMAGES?: R2Bucket;
}

export type { GameRecord };
