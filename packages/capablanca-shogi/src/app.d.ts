/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
declare global {
    namespace App {
        interface Platform {
            env?: {
                CAPABLANCA_SHOGI_KV: import('@cloudflare/workers-types').KVNamespace;
            };
        }
    }
}

export {};
