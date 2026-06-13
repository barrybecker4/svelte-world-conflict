export interface TankBattleRoomEnv {
    TANK_BATTLE_KV: KVNamespace;
    TANK_BATTLE_ROOM: DurableObjectNamespace;
    SHARED_STATE_WORKER_URL: string;
    LOG_LEVEL?: string;
}
