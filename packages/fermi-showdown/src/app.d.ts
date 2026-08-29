/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
declare global {
    const __APP_VERSION__: string;

    function $state<T>(initial?: T): T;
    function $derived<T>(expression: T): T;
    namespace $derived {
        function by<T>(fn: () => T): T;
    }
    function $effect(fn: () => void | (() => void)): void;
    function $props<T>(): T;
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
                FERMI_SHOWDOWN_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                WEBSOCKET_HIBERNATION_SERVER?: {
                    idFromName(name: string): unknown;
                    get(id: unknown): unknown;
                };
            };
            context: {
                waitUntil(promise: Promise<unknown>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }

    namespace svelteHTML {
        function mapElementTag<K extends keyof ElementTagNameMap>(tag: K): ElementTagNameMap[K];
        function mapElementTag<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K];
        function mapElementTag(tag: unknown): unknown;
        function createElement(element: unknown, attrs: unknown): unknown;
        function createElement(element: unknown, attrsEnhancers: unknown, attrs: unknown): unknown;
    }
}

export {};
