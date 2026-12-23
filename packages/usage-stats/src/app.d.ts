/// <reference path="../../shared-ui/src/svelte-runes.d.ts" />
declare global {
    namespace App {
        interface Platform {
            env?: {
                WORLD_CONFLICT_KV: import('@cloudflare/workers-types').KVNamespace;
                GALACTIC_CONFLICT_KV: import('@cloudflare/workers-types').KVNamespace;
                GALACTOPOLY_KV: import('@cloudflare/workers-types').KVNamespace;
                INTO_THE_SINGULARITY_KV: import('@cloudflare/workers-types').KVNamespace;
                FERMI_SHOWDOWN_KV: import('@cloudflare/workers-types').KVNamespace;
                QUANTUM_TTT_KV: import('@cloudflare/workers-types').KVNamespace;
                DND_KV: import('@cloudflare/workers-types').KVNamespace;
                TANK_BATTLE_KV: import('@cloudflare/workers-types').KVNamespace;
                SPACE_WAR_KV: import('@cloudflare/workers-types').KVNamespace;
                BOGGLE_KV: import('@cloudflare/workers-types').KVNamespace;
                BABBLE_KV: import('@cloudflare/workers-types').KVNamespace;
                MATCHWISE_KV: import('@cloudflare/workers-types').KVNamespace;
                CAPABLANCA_SHOGI_KV: import('@cloudflare/workers-types').KVNamespace;
                SUDOKU_RACE_KV: import('@cloudflare/workers-types').KVNamespace;
                WARFRONT_KV: import('@cloudflare/workers-types').KVNamespace;
                SNAKE_KV: import('@cloudflare/workers-types').KVNamespace;
                WEB_HOCKEY_KV: import('@cloudflare/workers-types').KVNamespace;
                SPLASH_KV: import('@cloudflare/workers-types').KVNamespace;
                MQ_KV: import('@cloudflare/workers-types').KVNamespace;
                Q_DAY_KV: import('@cloudflare/workers-types').KVNamespace;
                BARRICADE_KV: import('@cloudflare/workers-types').KVNamespace;
                CODE_CRACKER_KV: import('@cloudflare/workers-types').KVNamespace;
                ETHICS_CHECK_KV: import('@cloudflare/workers-types').KVNamespace;
                TIC_TAC_TOE_KV: import('@cloudflare/workers-types').KVNamespace;
            };
        }
    }
}

export {};
