import type { DurableObjectState } from '@cloudflare/workers-types';
import {
    createTickRoomHost,
    createTickRoomNotifyPortFromWorkerUrl,
    createTickRoomSharedStorePortFromWorkerUrl
} from './createTickRoomHost';
import type {
    TickRoomAdapter,
    TickRoomActionBase,
    TickRoomDoStoragePort,
    TickRoomGameState,
    TickRoomRecord
} from './types';

function wrapDoStorage(state: DurableObjectState): TickRoomDoStoragePort {
    return {
        get: key => state.storage.get(key),
        put: (key, value) => state.storage.put(key, value),
        delete: key => state.storage.delete(key).then(() => undefined),
        getAlarm: () => state.storage.getAlarm(),
        setAlarm: whenMs => state.storage.setAlarm(whenMs),
        deleteAlarm: () => state.storage.deleteAlarm()
    };
}

/**
 * Returns a Durable Object class whose fetch/alarm are backed by Tick Room Host.
 */
export function defineTickRoomDurableObject<
    TEnv,
    TRecord extends TickRoomRecord<TState>,
    TState extends TickRoomGameState,
    TAction extends TickRoomActionBase
>(adapter: TickRoomAdapter<TEnv, TRecord, TState, TAction>): new (
    state: DurableObjectState,
    env: TEnv
) => { fetch(request: Request): Promise<Response>; alarm(): Promise<void> } {
    return class TickRoomDurableObject {
        #host: ReturnType<typeof createTickRoomHost<TEnv, TRecord, TState, TAction>>;

        constructor(state: DurableObjectState, env: TEnv) {
            const gameId = state.id.name ?? state.id.toString();
            const workerUrl = adapter.getNotifyWorkerUrl(env);
            this.#host = createTickRoomHost(
                {
                    gameId,
                    doStorage: wrapDoStorage(state),
                    kv: adapter.getKvNamespace(env),
                    notifier: createTickRoomNotifyPortFromWorkerUrl<TState, TAction>(workerUrl),
                    sharedStore: createTickRoomSharedStorePortFromWorkerUrl(workerUrl)
                },
                adapter,
                env
            );
        }

        fetch(request: Request): Promise<Response> {
            return this.#host.fetch(request);
        }

        alarm(): Promise<void> {
            return this.#host.alarm();
        }
    };
}
