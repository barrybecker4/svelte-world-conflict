import { json } from '@sveltejs/kit';
import type { GameRecord } from '#lib/game/types.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { GameStorage } from '#lib/server/GameStorage.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';
import { RemoteVersionConflictError, VersionConflictError } from 'multiplayer-framework/shared';

const MAX_SAVE_ATTEMPTS = 3;

function isVersionConflict(error: unknown): boolean {
    return error instanceof VersionConflictError || error instanceof RemoteVersionConflictError;
}

export type MutationReject = { error: string; status: number };
export type MutationOutcome = GameRecord | MutationReject;

export function isMutationReject(value: MutationOutcome): value is MutationReject {
    return typeof value === 'object' && value !== null && 'error' in value && 'status' in value && !('gameId' in value);
}

export type NotifyMode = 'update' | 'started+update' | 'none';

export type RunGameMutationPorts = {
    loadGame: (gameId: string) => Promise<GameRecord | null>;
    saveGame: (game: GameRecord, expectedLastUpdateAt?: number) => Promise<void>;
    notifyUpdate: (game: GameRecord) => Promise<void>;
    notifyStarted: (game: GameRecord) => Promise<void>;
};

export function portsFromPlatform(platform: App.Platform): RunGameMutationPorts {
    const storage = GameStorage.create(platform);
    return {
        loadGame: id => storage.loadGame(id),
        saveGame: (game, expectedLastUpdateAt) => storage.saveGame(game, expectedLastUpdateAt),
        notifyUpdate: game =>
            game.status === 'PENDING'
                ? WebSocketNotifications.notifyLobbyRosterChange(game, false)
                : WebSocketNotifications.gameUpdate(game),
        notifyStarted: async game => {
            await WebSocketNotifications.lobbyGameRemoved(game.gameId);
            await WebSocketNotifications.gameStarted(game);
        }
    };
}

export type RunGameMutationOk = {
    ok: true;
    body: { success: true; game: GameRecord };
    raw: GameRecord;
};

export type RunGameMutationErr = {
    ok: false;
    error: string;
    status: number;
};

async function dispatchNotify(
    ports: RunGameMutationPorts,
    notify: NotifyMode | undefined,
    game: GameRecord
): Promise<void> {
    if (notify === undefined || notify === 'update') {
        await ports.notifyUpdate(game);
        return;
    }
    if (notify === 'none') return;
    if (notify === 'started+update') {
        await ports.notifyStarted(game);
        await ports.notifyUpdate(game);
    }
}

export function jsonMutationResult(result: RunGameMutationOk | RunGameMutationErr) {
    if (!result.ok) return json({ error: result.error }, { status: result.status });
    return json(result.body);
}

export async function runGameMutation(input: {
    ports: RunGameMutationPorts;
    gameId: string;
    viewerSlot: number | null;
    mutate: (game: GameRecord) => MutationOutcome;
    notify?: NotifyMode;
}): Promise<RunGameMutationOk | RunGameMutationErr> {
    for (let attempt = 0; attempt < MAX_SAVE_ATTEMPTS; attempt++) {
        const current = await input.ports.loadGame(input.gameId);
        if (!current) return { ok: false, error: 'Game not found', status: 404 };
        const expected = current.lastUpdateAt;
        const outcome = input.mutate(current);
        if (isMutationReject(outcome)) {
            return { ok: false, error: outcome.error, status: outcome.status };
        }
        const next = { ...outcome, lastUpdateAt: Date.now(), lastMoveAt: Date.now() };
        try {
            await input.ports.saveGame(next, expected);
            await dispatchNotify(input.ports, input.notify, next);
            const redacted = redactGameForSlot(next, input.viewerSlot);
            return { ok: true, body: { success: true, game: redacted }, raw: next };
        } catch (error) {
            if (!isVersionConflict(error) || attempt === MAX_SAVE_ATTEMPTS - 1) {
                throw error;
            }
        }
    }
    return { ok: false, error: 'Conflict', status: 409 };
}
