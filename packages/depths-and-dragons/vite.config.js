import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig({
    plugins: [
        tailwindcss(),
        sveltekit({
            preprocess: vitePreprocess(),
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
                $lib: './src/lib',
                'shared-ui': '../shared-ui/src',
                'shared-ui/*': '../shared-ui/src/*',
                '@dnd/game-core/data': '../dnd-game-core/data',
                '@dnd/game-core/data/*': '../dnd-game-core/data/*',
                '@dnd/game-core': '../dnd-game-core/src/index.ts',
                '@dnd/game-core/*': '../dnd-game-core/src/*',
                '$lib/game': '../dnd-game-core/src',
                '$lib/game/*': '../dnd-game-core/src/*'
            }
        })
    ],
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    resolve: {
        alias: [
            {
                find: /^@dnd\/game-core\/data\/(.*)/,
                replacement: resolve(__dirname, '../dnd-game-core/data/$1')
            },
            {
                find: /^@dnd\/game-core\/(.*)/,
                replacement: resolve(__dirname, '../dnd-game-core/src/$1')
            },
            {
                find: '@dnd/game-core',
                replacement: resolve(__dirname, '../dnd-game-core/src/index.ts')
            },
            {
                find: /^\$lib\/game\/(.*)/,
                replacement: resolve(__dirname, '../dnd-game-core/src/$1')
            },
            {
                find: '$lib/game',
                replacement: resolve(__dirname, '../dnd-game-core/src')
            },
            {
                find: 'multiplayer-framework/shared',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/shared/index.js')
            },
            {
                find: 'multiplayer-framework/client',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/client/index.js')
            },
            {
                find: 'multiplayer-framework/server',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/server/index.js')
            },
            {
                find: 'multiplayer-framework/worker',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/worker/index.js')
            },
            {
                find: 'shared-ui',
                replacement: resolve(__dirname, '../shared-ui/src/index.ts')
            }
        ]
    },
    test: {
        include: [
            'src/**/*.{test,spec}.{js,ts}',
            'worker/**/*.{test,spec}.{js,ts}',
            'scripts/**/*.{test,spec}.{js,ts}',
            '../dnd-game-core/src/**/*.{test,spec}.{js,ts}',
            '../dnd-game-core/src/__tests__/**/*.{test,spec}.{js,ts}'
        ],
        environment: 'node'
    }
});
