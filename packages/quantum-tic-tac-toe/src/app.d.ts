/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
declare global {
    namespace App {
        interface Platform {
            env?: {
                QUANTUM_TTT_KV: import('@cloudflare/workers-types').KVNamespace;
            };
        }
    }
}

export {};
