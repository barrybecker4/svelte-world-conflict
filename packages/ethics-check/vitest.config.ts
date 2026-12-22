import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    resolve: {
        alias: {
            '#lib': resolve(__dirname, 'src/lib'),
            'multiplayer-framework/shared': resolve(
                __dirname,
                '../multiplayer-framework/dist/shared/index.js'
            ),
            'multiplayer-framework/server': resolve(
                __dirname,
                '../multiplayer-framework/dist/server/index.js'
            ),
            'shared-ui': resolve(__dirname, '../shared-ui/src/index.ts')
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.ts'],
        exclude: ['tests/**', 'node_modules/**'],
        environment: 'node'
    }
});
