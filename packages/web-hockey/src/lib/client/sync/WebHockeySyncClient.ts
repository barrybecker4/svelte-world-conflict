import type { MalletState, WebHockeyState } from '#lib/game/entities/gameTypes.js';
import type { WebHockeyAction } from '#lib/game/actions/types.js';
import { reduceWebHockey } from '#lib/game/actions/reduce.js';
import {
    createActionSyncClient,
    type ActionSyncApplyResult,
    type ActionSyncClient
} from 'multiplayer-framework/shared';
import {
    isSlimTickTable,
    mergeSlimTableOnto
} from '#lib/game/sync/projectTickSnapshot.js';

function cloneMallets(mallets: Record<number, MalletState>): Record<number, MalletState> {
    const out: Record<number, MalletState> = {};
    for (const key of Object.keys(mallets)) {
        const slot = Number(key);
        const m = mallets[slot];
        if (m) out[slot] = { ...m };
    }
    return out;
}

/**
 * Clone dynamic fields; share immutable wall/vertex arrays; copy goals so
 * sealed mutations do not alias across sync generations.
 */
export function cloneGameState(state: WebHockeyState): WebHockeyState {
    return {
        gameId: state.gameId,
        phase: state.phase,
        gameplaySettings: { ...state.gameplaySettings },
        tableSize: state.tableSize,
        countdownTicksRemaining: state.countdownTicksRemaining,
        faceoffTicksRemaining: state.faceoffTicksRemaining,
        table: {
            ...state.table,
            vertices: state.table.vertices,
            walls: state.table.walls,
            goals: state.table.goals.map(g => ({ ...g }))
        },
        players: state.players.map(p => ({ ...p })),
        mallets: cloneMallets(state.mallets),
        puck: { ...state.puck },
        scores: { ...state.scores },
        lastTouchSlot: state.lastTouchSlot,
        sfxEvents: state.sfxEvents.map(e => ({ ...e })),
        puckStillTicks: state.puckStillTicks,
        eliminated: state.eliminated.slice(),
        winnerId: state.winnerId,
        endReason: state.endReason,
        tick: state.tick,
        rngSeed: state.rngSeed,
        rngState:
            state.rngState == null ? state.rngState : (JSON.parse(JSON.stringify(state.rngState)) as unknown),
        actionSeq: state.actionSeq
    };
}

export interface WebHockeySyncState {
    state: WebHockeyState | null;
    localSeq: number;
}

export class WebHockeySyncClient {
    private lastFullTable: WebHockeyState['table'] | null = null;

    private readonly client: ActionSyncClient<WebHockeyState, WebHockeyAction> = createActionSyncClient({
        reduce: reduceWebHockey,
        clone: cloneGameState,
        prevMode: 'reference',
        getActionSeq: state => state.actionSeq,
        afterCloneSnapshot: state => {
            if (isSlimTickTable(state.table) && this.lastFullTable) {
                state.table = mergeSlimTableOnto(this.lastFullTable, state.table);
            }
            if (!isSlimTickTable(state.table)) {
                this.lastFullTable = state.table;
            }
        }
    });

    getSnapshot(): WebHockeySyncState {
        const snap = this.client.getSnapshot();
        return { state: snap.state, localSeq: snap.localSeq };
    }

    onStateChange(callback: (state: WebHockeyState, prev: WebHockeyState | null) => void): void {
        this.client.onStateChange((state, prev) => callback(state, prev));
    }

    applySnapshot(gameState: WebHockeyState, seq: number, lastUpdateAt?: number): void {
        this.client.applySnapshot(gameState, seq, lastUpdateAt);
    }

    applyAction(seq: number, action: WebHockeyAction, lastUpdateAt?: number): ActionSyncApplyResult {
        return this.client.applyAction(seq, action, lastUpdateAt);
    }

    applyLocalAction(action: WebHockeyAction): void {
        this.client.applyLocalAction(action);
    }

    reset(initial: WebHockeyState, seq?: number): void {
        if (!isSlimTickTable(initial.table)) {
            this.lastFullTable = initial.table;
        }
        this.client.reset(initial, seq);
    }
}
