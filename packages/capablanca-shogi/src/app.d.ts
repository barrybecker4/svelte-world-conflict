/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
declare global {
    const __APP_VERSION__: string;

    namespace App {
        interface Platform {
            env?: {
                CAPABLANCA_SHOGI_KV: import('@cloudflare/workers-types').KVNamespace;
            };
        }
    }
}

export {};
