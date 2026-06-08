import type { GameRecord } from '@dnd/game-core/types';

export interface DndWorkerEnv {
    DND_KV: KVNamespace;
    AUTH_KV?: KVNamespace;
    DND_SESSION: DurableObjectNamespace;
    AI: Ai;
    RULES_INDEX?: VectorizeIndex;
    LORE_INDEX?: VectorizeIndex;
    /** `keyword` = chunks.json only (no embed). `vectorize` = embed + Vectorize when RULES_INDEX is bound. */
    RAG_MODE?: string;
    LLM_PROVIDER?: string;
    EMBEDDING_PROVIDER?: string;
    /** Workers AI model id for DM narrative (default: llama-3.3-70b fp8 fast) */
    WORKERS_AI_NARRATIVE_MODEL?: string;
    /** Workers AI model id for bookkeeping JSON */
    WORKERS_AI_STRUCTURED_MODEL?: string;
    /** When "true", skip pre-turn PlayerBeatPlan LLM (empty plan; dev emergency only) */
    DND_SKIP_BEAT_PLAN?: string;
    /** When "true", use canned LLM responses for E2E tests (never in production) */
    E2E_STUB_LLM?: string;
    /** Workers AI embedding model id for RAG */
    WORKERS_AI_EMBED_MODEL?: string;
    /** Max tokens for DM narrative (string in wrangler vars). Default from constants. */
    WORKERS_AI_NARRATIVE_MAX_TOKENS?: string;
    SHARED_STATE_WORKER_URL?: string;
    /** Local Pages origin for pulling game snapshots (dev: http://127.0.0.1:5177). */
    PAGES_APP_URL?: string;
    SERVICE_AUTH_SECRET?: string;
    ANTHROPIC_API_KEY?: string;
    OPENAI_API_KEY?: string;
    GEMINI_API_KEY?: string;
    SCENE_IMAGES?: R2Bucket;
    /** Bundled static/characters (full.webp per slug); used for consistent scene refs when HTTP to Pages fails. */
    CHARACTER_PORTRAITS?: Fetcher;
    /** Public HTTP origin for this session worker (no trailing slash). Required for scene image URLs. */
    SESSION_PUBLIC_URL?: string;
    /** Flux 2 model for consistent scene images (default flux-2-klein-4b). */
    WORKERS_AI_SCENE_IMAGE_MODEL?: string;
    /** Flux Klein guidance scale (default 3.5). */
    WORKERS_AI_SCENE_IMAGE_GUIDANCE?: string;
}

export type { GameRecord };
