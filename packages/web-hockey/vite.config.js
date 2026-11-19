import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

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
                    persist: { path: '.wrangler/web-hockey-state' }
                }
            })
        })
    ],
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    server: {
        ...(process.env.PW_E2E === '1'
            ? { hmr: false }
            : {
                  watch: {
                      ignored: [
                          '**/playwright-report/**',
                          '**/test-results/**',
                          '**/.wrangler/**',
                          '**/blob-report/**',
                          '**/tests/**'
                      ]
                  }
              })
    },
    resolve: {
        alias: {
            'multiplayer-framework/shared': resolve(__dirname, '../multiplayer-framework/dist/shared/index.js'),
            'multiplayer-framework/client': resolve(__dirname, '../multiplayer-framework/dist/client/index.js'),
            'multiplayer-framework/server': resolve(__dirname, '../multiplayer-framework/dist/server/index.js'),
            'multiplayer-framework/worker': resolve(__dirname, '../multiplayer-framework/dist/worker/index.js'),
            'shared-ui': resolve(__dirname, '../shared-ui/src/index.ts')
        }
    },
    build: {
        rolldownOptions: {
            external: ['node:async_hooks']
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}'],
        environment: 'node',
        globals: true
    }
});
