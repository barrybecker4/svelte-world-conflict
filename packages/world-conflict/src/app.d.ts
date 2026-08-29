/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
// See https://svelte.dev/docs/kit/types#app.d.ts
//import { PlatformProxy } from 'wrangler';

// See https://kit.svelte.dev/docs/types#app
declare global {
    // App version injected at build time from package.json
    const __APP_VERSION__: string;

    interface Window {
        __APP_VERSION__?: string;
    }

    namespace App {
        interface Error {}
        interface Locals {
            user: import('multiplayer-framework/shared').User | null;
        }
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                WORLD_CONFLICT_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                AUTH_KV?: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                };
                SESSION_SIGNING_SECRET?: string;
                AUTH_APP_BASE_URL?: string;
                AUTH_COOKIE_DOMAIN?: string;
                ACCOUNT_PLATFORM_URL?: string;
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
