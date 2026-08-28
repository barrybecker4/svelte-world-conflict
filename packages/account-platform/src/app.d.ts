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
                AUTH_KV?: KVNamespace;
                SESSION_SIGNING_SECRET?: string;
                RESEND_API_KEY?: string;
                RESEND_AUDIENCE_ID?: string;
                AUTH_FROM_EMAIL?: string;
                AUTH_APP_BASE_URL?: string;
                AUTH_COOKIE_DOMAIN?: string;
                AUTH_COOKIE_NAME?: string;
            };
            context?: ExecutionContext;
        }
    }
}

export {};
