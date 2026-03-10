import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
    preprocess: vitePreprocess(),
    kit: {
        adapter: adapter({
            fallback: 'spa',
            routes: {
                include: ['/*'],
                exclude: ['<all>']
            },
            platformProxy: {
                configPath: 'wrangler.toml',
                persist: { path: '.wrangler/its-state' }
            }
        }),
        alias: {
            'shared-ui': '../shared-ui/src',
            'shared-ui/*': '../shared-ui/src/*'
        }
    }
};

export default config;
