import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
    preprocess: vitePreprocess(),
    kit: {
        adapter: adapter({
            routes: {
                include: ['/*'],
                exclude: ['<all>']
            },
            platformProxy: {
                configPath: 'wrangler.toml',
                persist: { path: '.wrangler/tank-battle-state' }
            }
        }),
        alias: {
            'shared-ui': '../shared-ui/src',
            'shared-ui/*': '../shared-ui/src/*'
        }
    }
};

export default config;
