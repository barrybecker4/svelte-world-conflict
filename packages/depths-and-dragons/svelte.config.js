import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const gameCoreSrc = resolve(__dirname, '../dnd-game-core/src');

/** @type {import('@sveltejs/kit').Config} */
const config = {
    preprocess: vitePreprocess(),
    vite: {
        resolve: {
            alias: [
                {
                    find: /^@dnd\/game-core\/data\/(.*)$/,
                    replacement: `${resolve(__dirname, '../dnd-game-core/data')}/$1`
                },
                { find: /^\$lib\/game\/(.*)$/, replacement: `${gameCoreSrc}/$1` },
                { find: '$lib/game', replacement: gameCoreSrc }
            ]
        }
    },
    kit: {
        adapter: adapter({
            routes: {
                include: ['/*'],
                exclude: ['<all>']
            },
            platformProxy: {
                configPath: 'wrangler.toml',
                persist: { path: '.wrangler/depths-state' }
            }
        }),
        alias: {
            'shared-ui': '../shared-ui/src',
            'shared-ui/*': '../shared-ui/src/*',
            '@dnd/game-core/data': '../dnd-game-core/data',
            '@dnd/game-core/data/*': '../dnd-game-core/data/*',
            '@dnd/game-core': '../dnd-game-core/src/index.ts',
            '@dnd/game-core/*': '../dnd-game-core/src/*',
            '$lib/game': '../dnd-game-core/src',
            '$lib/game/*': '../dnd-game-core/src/*'
        }
    }
};

export default config;
