import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [
        svelte({
            dynamicCompileOptions({ filename }) {
                // node_modules components (e.g. @storybook/svelte's PreviewRender) may be
                // legacy OR runes; undefined lets the compiler auto-detect per file instead
                // of inheriting the global runes:true from svelte.config.js.
                if (filename.includes('node_modules')) {
                    return { runes: undefined };
                }
                return { runes: true };
            }
        })
    ]
});
