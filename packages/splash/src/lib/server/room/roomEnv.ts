export interface SplashRoomEnv {
    SPLASH_KV: KVNamespace;
    SPLASH_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
