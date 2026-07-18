/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
/// <reference types="svelte" />
declare global {
    const __APP_VERSION__: string;

    interface Window {
        __APP_VERSION__?: string;
    }

    namespace App {
        interface Error {}
        interface Locals {}
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                WARFRONT_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                ROOM_WORKER_URL?: string;
                WARFRONT_ROOM_SERVICE?: Fetcher;
            };
            context: {
                waitUntil(promise: Promise<any>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }
}

export {};
