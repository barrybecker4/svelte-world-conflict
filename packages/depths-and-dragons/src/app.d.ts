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
            entitlement: import('multiplayer-framework/shared').Entitlement | null;
            isEntitled: boolean;
        }
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                DND_KV: KVNamespace;
                AUTH_KV?: KVNamespace;
                SESSION_WORKER_URL?: string;
                MULTIPLAYER_WORKER_URL?: string;
                SESSION_SIGNING_SECRET?: string;
                RESEND_API_KEY?: string;
                AUTH_FROM_EMAIL?: string;
                AUTH_APP_BASE_URL?: string;
                REQUIRE_PAID_SUBSCRIPTION?: string;
                ENTITLEMENT_ALLOWLIST_EMAILS?: string;
                STRIPE_SECRET_KEY?: string;
                STRIPE_WEBHOOK_SECRET?: string;
                STRIPE_PRICE_LIFETIME?: string;
                STRIPE_PRICE_MONTHLY?: string;
                SERVICE_AUTH_SECRET?: string;
                AUTH_DEV_BYPASS?: string;
                E2E_TEST_MODE?: string;
                DND_NEAR_LEVEL_UP_START?: string;
            };
            context: {
                waitUntil(promise: Promise<unknown>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }
}

export {};
