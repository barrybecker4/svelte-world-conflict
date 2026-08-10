export interface WebHockeyRoomEnv {
    WEB_HOCKEY_KV: KVNamespace;
    WEB_HOCKEY_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
