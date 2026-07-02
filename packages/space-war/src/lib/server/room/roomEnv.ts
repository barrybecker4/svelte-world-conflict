export interface SpaceWarRoomEnv {
    SPACE_WAR_KV: KVNamespace;
    SPACE_WAR_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
