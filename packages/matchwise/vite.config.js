import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

export default defineConfig({
    plugins: [tailwindcss(), sveltekit()],
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    server: {
        // E2E: disable file watching/HMR entirely — otherwise artifact writes or
        // shared-ui edits full-reload the page and wipe name-gate state mid-test.
        ...(process.env.PW_E2E === '1'
            ? { hmr: false, watch: null }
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
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}'],
        environment: 'node'
    }
});
