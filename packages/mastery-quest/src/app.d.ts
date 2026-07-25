/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
/// <reference types="svelte" />
declare global {
    namespace App {
        interface Locals {
            user: import('multiplayer-framework/shared').User | null;
            entitlement: import('multiplayer-framework/shared').Entitlement | null;
            isEntitled: boolean;
        }
        interface Platform {
            env?: {
                MQ_KV?: KVNamespace;
                AUTH_KV?: KVNamespace;
                SESSION_WORKER_URL?: string;
                MULTIPLAYER_WORKER_URL?: string;
                SESSION_SIGNING_SECRET?: string;
                REQUIRE_PAID_SUBSCRIPTION?: string;
                AUTH_APP_BASE_URL?: string;
                RESEND_API_KEY?: string;
            };
            context?: ExecutionContext;
        }
    }
}

export {};
