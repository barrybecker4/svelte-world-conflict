import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
    plugins: [svelte()],
    resolve: { conditions: ['browser'] },
    test: {
        environment: 'jsdom',
        include: ['src/**/*.{test,spec,test.svelte}.ts']
    }
});
