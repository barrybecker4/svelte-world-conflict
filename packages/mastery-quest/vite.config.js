import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    plugins: [tailwindcss(), sveltekit()],
    resolve: {
        alias: {
            'multiplayer-framework/shared': resolve(__dirname, '../multiplayer-framework/dist/shared/index.js'),
            'multiplayer-framework/client': resolve(__dirname, '../multiplayer-framework/dist/client/index.js'),
            'multiplayer-framework/server': resolve(__dirname, '../multiplayer-framework/dist/server/index.js'),
            'multiplayer-framework/worker': resolve(__dirname, '../multiplayer-framework/dist/worker/index.js'),
            'shared-ui': resolve(__dirname, '../shared-ui/src/index.ts'),
            '@mastery-quest/game-core': resolve(__dirname, '../mastery-quest-core/src/index.ts')
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}', 'worker/**/*.{test,spec}.{js,ts}'],
        environment: 'node'
    }
});
