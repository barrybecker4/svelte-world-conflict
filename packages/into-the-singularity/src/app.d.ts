/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
// See https://svelte.dev/docs/kit/types#app.d.ts

interface ImportMetaEnv {
    readonly VITE_DISCORD_INVITE_URL?: string;
    readonly VITE_CARTO_BASEMAP_KEY?: string;
}

declare global {
    const __APP_VERSION__: string;

    // Svelte 5 runes (so TS recognizes them when "types" omits svelte)
    function $state<T>(initial?: T): T;
    function $derived<T>(expression: T): T;
    namespace $derived {
        function by<T>(fn: () => T): T;
    }
    function $effect(fn: () => void | (() => void)): void;
    namespace $effect {
        function pre(fn: () => void | (() => void)): void;
    }
    function $props(): any;
    function $bindable<T>(fallback?: T): T;

    namespace App {
        interface Error {}
        interface Locals {
            user: import('multiplayer-framework/shared').User | null;
        }
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                AUTH_KV?: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                };
                SESSION_SIGNING_SECRET?: string;
                AUTH_APP_BASE_URL?: string;
                AUTH_COOKIE_DOMAIN?: string;
                ACCOUNT_PLATFORM_URL?: string;
                INTO_THE_SINGULARITY_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                GAME_ROOM_SERVICE?: Fetcher;
                GAME_ROOM_WORKER_URL?: string;
                WEBSOCKET_HIBERNATION_SERVER: {
                    idFromName(name: string): any;
                    get(id: any): any;
                };
            };
            context: {
                waitUntil(promise: Promise<any>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }
}

export {};
