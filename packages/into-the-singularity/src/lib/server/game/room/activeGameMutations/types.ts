import type { GameRecord, GameState } from '#lib/game/types.js';
import type { SharePriceBroadcastState } from '#lib/game/simulation/companyDaily.js';

/** In-memory loop slice used when applying ACTIVE mutations in GameRoom. */
export type MutationLoopContext = {
    gameRecord: GameRecord;
    state: GameState;
    broadcastState: SharePriceBroadcastState | null;
    lastSaveAt: number;
    accumulatedDays: number;
};

export type MutationSuccess = {
    ok: true;
    status: number;
    body: Record<string, unknown>;
};

export type MutationFailure = {
    ok: false;
    status: number;
    body: { error: string };
};

export type MutationResult = MutationSuccess | MutationFailure;

export function jsonResponse(result: MutationResult): Response {
    return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { 'Content-Type': 'application/json' }
    });
}
