import type { GameRecord } from '../src/lib/game/types';

export interface DndWorkerEnv {
    DND_KV: KVNamespace;
    DND_SESSION: DurableObjectNamespace;
    AI: Ai;
    RULES_INDEX?: VectorizeIndex;
    LLM_PROVIDER?: string;
    EMBEDDING_PROVIDER?: string;
    /** Workers AI model id for DM narrative (default: llama-3.3-70b fp8 fast) */
    WORKERS_AI_NARRATIVE_MODEL?: string;
    /** Workers AI model id for bookkeeping JSON */
    WORKERS_AI_STRUCTURED_MODEL?: string;
    /** Workers AI embedding model id for RAG */
    WORKERS_AI_EMBED_MODEL?: string;
    SHARED_STATE_WORKER_URL?: string;
    ANTHROPIC_API_KEY?: string;
    OPENAI_API_KEY?: string;
    GEMINI_API_KEY?: string;
    SCENE_IMAGES?: R2Bucket;
}

export type { GameRecord };
