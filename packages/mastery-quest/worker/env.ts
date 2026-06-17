export interface MqWorkerEnv {
    MQ_KV: KVNamespace;
    AUTH_KV?: KVNamespace;
    MQ_SESSION: DurableObjectNamespace;
    AI: Ai;
    CONCEPT_IMAGES?: R2Bucket;
    LLM_PROVIDER?: string;
    /** Workers AI model for teacher narrative/response streaming */
    WORKERS_AI_MAIN_MODEL?: string;
    /** Workers AI model for structured evaluation JSON */
    WORKERS_AI_EVAL_MODEL?: string;
    /** Max tokens for teacher response */
    WORKERS_AI_MAIN_MAX_TOKENS?: string;
    /** When "true", use canned LLM responses for E2E tests */
    E2E_STUB_LLM?: string;
    SHARED_STATE_WORKER_URL?: string;
    /** Local Pages origin for pulling game snapshots */
    PAGES_APP_URL?: string;
    /** Public HTTP origin for this session worker (no trailing slash) */
    SESSION_PUBLIC_URL?: string;
    SERVICE_AUTH_SECRET?: string;
    ANTHROPIC_API_KEY?: string;
    OPENAI_API_KEY?: string;
    REQUIRE_PAID_SUBSCRIPTION?: string;
}
