/**
 * Tick Room Host — alarm-driven ACTIVE Game DO runtime (ADR 0013).
 */

export interface TickRoomGameState {
    actionSeq: number;
    phase: string;
}

export interface TickRoomRecord<TState extends TickRoomGameState> {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED' | string;
    gameState?: TState;
    lastUpdateAt: number;
}

export type TickRoomActionBase = { type: string; slotIndex?: number; atTick?: number };

export type ValidateResignResult<TAction> =
    { ok: true; action: TAction } | { ok: false; status: number; error: string };

/**
 * Optional idle policy: reclaim ACTIVE rooms when humans go AFK so DO alarms stop.
 * Presence uses room WebSocket pings; action uses gameplay `submitAction` only.
 */
export interface TickRoomIdleTimeout<TState extends TickRoomGameState, TAction> {
    /** Max age of last presence (ping/subscribe/message) for a presence-tracked human. */
    presenceMs?: number;
    /**
     * Soft warn before presence kick: broadcast `playerAway` once a slot exceeds this age
     * (and is still under `presenceMs`). Omit to disable warnings.
     */
    presenceWarnMs?: number;
    /** Max age of last human gameplay action while in an action-idle phase. */
    actionMs?: number;
    /**
     * When a presence-tracked human exceeds `presenceMs`:
     * - `finishMatch` (default): finish the whole match only when **every** tracked human is stale
     * - `resignAbsent`: resign each stale seat via `validateResign`; finish with
     *   `createIdleTimeoutAction` only when every tracked human is still stale afterward
     *   (or resigns already finished the match)
     */
    absentHumanPolicy?: 'finishMatch' | 'resignAbsent';
    getPlayerSlots(state: TState): number[];
    /** Non-AI participant whose presence is required (includes respawning seats). */
    isPresenceHuman(state: TState, slotIndex: number): boolean;
    /** Non-AI participant expected to send gameplay actions. */
    isActionableHuman(state: TState, slotIndex: number): boolean;
    /** Default: `phase === 'playing'`. */
    isActionIdlePhase?(state: TState): boolean;
    /**
     * When true, never timeout while any AI is alive (defaults to false).
     * Use for games where AI keeps the match active regardless of human input.
     */
    hasActiveAI?(state: TState): boolean;
    createIdleTimeoutAction(): TAction;
}

/** Game-owned rules + wiring for one Tick Room Host. */
export interface TickRoomAdapter<
    TEnv,
    TRecord extends TickRoomRecord<TState>,
    TState extends TickRoomGameState,
    TAction extends TickRoomActionBase
> {
    roomName: string;
    tickMs: number;
    /**
     * `server` (default): host alarms run tickFrame at tickMs.
     * `client`: host is an action relay; clients advance ticks locally. Requires cloneState + getSimTick.
     */
    tickDrive?: 'server' | 'client';
    /**
     * Throttle KV put on pure ticks (default 5000ms). Recovery freshness only —
     * live clients follow the WebSocket action stream. Client actions / resign / finish always persist.
     */
    kvThrottleMs?: number;
    /**
     * Throttle DO storage.put on pure ticks and high-rate client actions (default 30000ms).
     * Recovery freshness only — live clients follow the WebSocket stream. Must not block
     * tick/action broadcast (fire-and-forget). Resign / idle / finish / start still await persist.
     */
    doStorageThrottleMs?: number;
    /**
     * Optional summary of irreversible progress (e.g. destroyed walls + eliminations). When the
     * value changes after a tick or client action, the DO persists immediately instead of waiting
     * for `doStorageThrottleMs`, so a DO restart cannot roll those events back.
     */
    durableCheckpointKey?(state: TState): string | number;
    /**
     * Hold the first tick until every required slot has subscribed to the room WebSocket (or
     * `maxWaitMs` passes), so a countdown that runs on ticks starts when players can see it.
     * Only applies while `isAtStart(state)` is true, so a mid-match DO restart never stalls.
     */
    startGate?: {
        getRequiredSlots(state: TState): number[];
        isAtStart(state: TState): boolean;
        maxWaitMs: number;
    };
    alarmJitterWarnMs?: number;
    /**
     * Schedule each tick alarm `tickMs` after the previous tick's *target* time instead of
     * `tickMs` after the previous tick *finished*, so alarm delivery latency does not stretch
     * every interval. After a stall the next tick fires immediately (one tick, no burst).
     * Off by default because it raises the effective tick rate of games tuned to the slower one.
     */
    fixedRateTicks?: boolean;

    reduce(state: TState, action: TAction): void;
    isQuiescent(state: TState): boolean;
    createTickAction(): TAction;
    /**
     * How server-drive ticks reach clients (ignored when tickDrive is `client`):
     * - `action` (default): broadcast `gameAction` tickFrame (clients must receive contiguous seq).
     * - `snapshot`: broadcast room `gameSnapshot` only (gap-tolerant; host state is authoritative).
     * Use `snapshot` for high-rate physics where missed mallet/tick actions would desync scores.
     */
    tickSync?: 'action' | 'snapshot';
    /**
     * When false, host still reduces client `submitAction` inputs and bumps actionSeq, but does
     * not fan them out as `gameAction` (peers adopt state from the next tick snapshot).
     * Default true. Resign / idleTimeout still relay when those paths broadcast.
     * Intended with `tickSync: 'snapshot'` so high-rate inputs cannot open seq gaps.
     */
    relayClientActions?: boolean;
    /**
     * Optional: after reduce on a host-produced tickFrame, replace the action
     * that is broadcast (e.g. attach a packed fluid snapshot). Clients that
     * receive a decorated tick must adopt the snapshot instead of re-simulating.
     * Only used when tickSync is `action` (default).
     */
    decorateTickAction?(state: TState, action: TAction): TAction;
    /**
     * Optional: project host state before alarm-path `gameSnapshot` broadcast when
     * `tickSync` is `snapshot`. Full state is still sent on subscribe / requestSnapshot / finish.
     * Use to omit static geometry from high-rate ticks.
     */
    projectTickSnapshot?(state: TState): TState;
    parseClientAction(raw: unknown): TAction | null;
    validateResign(record: TRecord, slotIndex: number): ValidateResignResult<TAction>;

    /** Required when tickDrive is `client`. */
    cloneState?(state: TState): TState;
    /** Sim tick counter on state (e.g. Snake `state.tick`). Required when tickDrive is `client`. */
    getSimTick?(state: TState): number;
    /**
     * Compact state fingerprint for checksum / finish verify (client tick drive).
     * When set, clients should send periodic `stateChecksum` messages.
     */
    hashState?(state: TState): string;
    /** How often clients should checksum (sim ticks). Default 40 (~2s at 20 Hz). */
    checksumIntervalTicks?: number;

    getKvNamespace(env: TEnv): { put(key: string, value: string): Promise<void> };
    kvKeyPrefix: string;
    getNotifyWorkerUrl(env: TEnv): string;

    migrateRecord?(record: TRecord): void;
    onGameCompleted?(ctx: { record: TRecord; env: TEnv }): Promise<void>;
    /**
     * When true, closing the last subscribed room WebSocket for a slot applies resign
     * (after `disconnectResignGraceMs` if set). Another live session for the same slot
     * (reload / second tab) cancels resign.
     */
    resignOnDisconnect?: boolean;
    /**
     * Delay before resignOnDisconnect fires after the last session for a slot closes.
     * Default 0 (immediate). Brief network blips / reloads should use ~30–45s.
     * While pending, peers get `playerConnection` status `reconnecting`.
     */
    disconnectResignGraceMs?: number;
    /** When set, abandoned/AFK matches force-finish to stop DO alarm usage. */
    idleTimeout?: TickRoomIdleTimeout<TState, TAction>;
}

export interface TickRoomDoStoragePort {
    get<T>(key: string): Promise<T | undefined>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<void>;
    getAlarm(): Promise<number | null>;
    setAlarm(whenMs: number): Promise<void>;
    deleteAlarm(): Promise<void>;
}

export interface TickRoomNotifyPort<TState, TAction> {
    gameSnapshot(gameId: string, gameState: TState, seq: number, lastUpdateAt: number): Promise<void>;
    gameAction(gameId: string, seq: number, action: TAction, lastUpdateAt: number): Promise<void>;
    gameEnded(gameId: string, gameState: TState): Promise<void>;
}

export interface TickRoomKvPort {
    put(key: string, value: string): Promise<void>;
}

/** Shared game-state store (Pages reads this; room KV is not the Pages KV in local dev). */
export interface TickRoomSharedStorePort<TRecord> {
    save(record: TRecord): Promise<void>;
}

export interface TickRoomHostPorts<TState extends TickRoomGameState, TAction> {
    gameId: string;
    doStorage: TickRoomDoStoragePort;
    kv: TickRoomKvPort;
    notifier: TickRoomNotifyPort<TState, TAction>;
    /** When set, finish publishes COMPLETED here so later reads do not probe the room. */
    sharedStore?: TickRoomSharedStorePort<TickRoomRecord<TState>>;
    now?: () => number;
    createWebSocketPair?: () => { client: WebSocket; server: WebSocket };
}

export interface TickRoomHost {
    fetch(request: Request): Promise<Response>;
    alarm(): Promise<void>;
}

export const TICK_ROOM_STORAGE_KEY = 'gameRecord';
export { TICK_ROOM_CLIENT_DRIVE_KEY } from './clientDrive';
