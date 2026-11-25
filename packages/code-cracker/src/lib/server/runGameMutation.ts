import { json } from '@sveltejs/kit';
import type { GameRecord } from '#lib/game/types.js';
import { redactGameForSlot } from '#lib/game/redact.js';
import { GameStorage } from '#lib/server/GameStorage.js';
import { GameStatsService } from '#lib/server/storage/GameStatsService.js';
import { WebSocketNotifications } from '#lib/server/WebSocketNotifier.js';

export type MutationReject = { error: string; status: number };

export type MutationOutcome = GameRecord | MutationReject;

export function isMutationReject(value: MutationOutcome): value is MutationReject {
    return (
        typeof value === 'object' &&
        value !== null &&
        'error' in value &&
        'status' in value &&
        !('gameId' in value)
    );
}

export type NotifyMode = 'update' | 'started+update' | 'none';

export type RunGameMutationPorts = {
    loadGame: (gameId: string) => Promise<GameRecord | null>;
    saveGame: (game: GameRecord) => Promise<void>;
    notifyUpdate: (game: GameRecord) => Promise<void>;
    notifyStarted: (game: GameRecord) => Promise<void>;
    recordCompleted: () => Promise<void>;
};

export function portsFromPlatform(platform: App.Platform): RunGameMutationPorts {
    const storage = GameStorage.create(platform);
    return {
        loadGame: id => storage.loadGame(id),
        saveGame: game => storage.saveGame(game),
        notifyUpdate: game => WebSocketNotifications.gameUpdate(game),
        notifyStarted: game => WebSocketNotifications.gameStarted(game),
        recordCompleted: () => GameStatsService.create(platform).recordGameCompleted()
    };
}

export type RunGameMutationOk = {
    ok: true;
    body: { success: true; game: GameRecord } | GameRecord;
    raw: GameRecord;
};

export type RunGameMutationErr = {
    ok: false;
    error: string;
    status: number;
};

export type RunGameMutationInput = {
    ports: RunGameMutationPorts;
    gameId: string;
    viewerSlot: number | null;
    mutate: (game: GameRecord) => MutationOutcome;
    notify?: NotifyMode | ((game: GameRecord) => Promise<void>);
    recordCompletion?: boolean;
    /** Only save + notify when lastUpdateAt or status changed. */
    saveIfChanged?: boolean;
    /** When false, body is the redacted game only. Default true. */
    successEnvelope?: boolean;
};

async function dispatchNotify(
    ports: RunGameMutationPorts,
    notify: NotifyMode | ((game: GameRecord) => Promise<void>) | undefined,
    game: GameRecord
): Promise<void> {
    if (notify === undefined || notify === 'none') return;
    if (typeof notify === 'function') {
        await notify(game);
        return;
    }
    if (notify === 'started+update') {
        await ports.notifyStarted(game);
        await ports.notifyUpdate(game);
        return;
    }
    await ports.notifyUpdate(game);
}

export function jsonMutationResult(result: RunGameMutationOk | RunGameMutationErr) {
    if (!result.ok) return json({ error: result.error }, { status: result.status });
    return json(result.body);
}

export async function runGameMutation(
    input: RunGameMutationInput
): Promise<RunGameMutationOk | RunGameMutationErr> {
    const {
        ports,
        gameId,
        viewerSlot,
        mutate,
        notify = 'update',
        recordCompletion = true,
        saveIfChanged = false,
        successEnvelope = true
    } = input;

    const loaded = await ports.loadGame(gameId);
    if (!loaded) return { ok: false, error: 'Game not found', status: 404 };

    const prevStatus = loaded.status;
    const prevUpdate = loaded.lastUpdateAt;
    const outcome = mutate(loaded);
    if (isMutationReject(outcome)) {
        return { ok: false, error: outcome.error, status: outcome.status };
    }

    const next = outcome;
    const changed = next.lastUpdateAt !== prevUpdate || next.status !== prevStatus;
    const shouldPersist = !saveIfChanged || changed;

    if (shouldPersist) {
        await ports.saveGame(next);
        if (recordCompletion && prevStatus !== 'COMPLETED' && next.status === 'COMPLETED') {
            await ports.recordCompleted();
        }
        await dispatchNotify(ports, notify, next);
    }

    const redacted = redactGameForSlot(next, viewerSlot);
    return {
        ok: true,
        raw: next,
        body: successEnvelope ? { success: true, game: redacted } : redacted
    };
}
