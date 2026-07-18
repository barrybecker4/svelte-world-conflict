export interface WarfrontRoomEnv {
    WARFRONT_KV: KVNamespace;
    WARFRONT_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
