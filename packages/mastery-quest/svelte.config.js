import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));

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
                persist: { path: '.wrangler/mq-state' }
            }
        }),
        alias: {
            'shared-ui': '../shared-ui/src',
            'shared-ui/*': '../shared-ui/src/*',
            '@mastery-quest/game-core': resolve(__dirname, '../mastery-quest-core/src/index.ts'),
            '@mastery-quest/game-core/*': '../mastery-quest-core/src/*'
        }
    }
};

export default config;
