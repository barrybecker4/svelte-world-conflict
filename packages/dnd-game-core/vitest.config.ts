import { defineConfig } from 'vitest/config';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
    resolve: {
        alias: {
            '@dnd/game-core': resolve(__dirname, 'src/index.ts'),
            '@dnd/game-core/': resolve(__dirname, 'src/')
        }
    },
    test: {
        environment: 'node',
        include: ['src/**/*.test.ts', 'src/**/*.integration.test.ts']
    }
});
