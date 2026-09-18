/** Minimal player shape for rematch seat checks. */
export type RematchPlayerLike = {
    slotIndex: number;
    name: string;
    isAI?: boolean;
};

/** Optional sim phase — arena games finish (`phase: finished`) before record status becomes COMPLETED. */
export type RematchGameStateLike = {
    phase?: string;
};

/** Game record fields required by shared rematch helpers. */
export type RematchGameRecordLike = {
    status: string;
    players: RematchPlayerLike[];
    rematchGameId?: string;
    rematchArrivedSlots?: number[];
    lastUpdateAt?: number;
    /** Arena tick-room / action-sync games expose finish via gameState.phase. */
    gameState?: RematchGameStateLike | null;
};
