export interface SnakeRoomEnv {
    SNAKE_KV: KVNamespace;
    SNAKE_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
