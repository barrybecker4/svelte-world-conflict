import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['src/**/*.{test,spec}.ts'],
        exclude: ['tests/**', 'node_modules/**']
    }
});
