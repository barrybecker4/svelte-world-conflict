import devtoolsJson from 'vite-plugin-devtools-json';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { getPlatformProxy } from 'wrangler';
import { defineConfig } from 'vitest/config';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const platformProxy = {
    configPath: 'wrangler.toml',
    persist: { path: '.wrangler/its-state' }
};

// adapter-cloudflare 8 no longer implements `emulate()`, so Vite dev never
// sets `event.platform`. Restore the adapter 7 behavior.
function withDevPlatform(base) {
    const { vite, ...rest } = base;
    return {
        ...rest,
        // adapter-cloudflare 8's vite.getRequest throws TypeError: Invalid URL in Vite SSR.
        // Keep other adapter vite plugins; use Kit's default getRequest.
        vite: vite ? { ...vite, getRequest: undefined } : undefined,
        emulate() {
            let emulated;
            const getEmulated = async () => {
                const proxy = await getPlatformProxy(platformProxy);
                const platform = {
                    env: proxy.env,
                    ctx: proxy.ctx,
                    context: proxy.ctx,
                    caches: proxy.caches,
                    cf: proxy.cf
                };
                const env = {};
                for (const key of Object.keys(proxy.env)) {
                    Object.defineProperty(env, key, {
                        get() {
                            throw new Error(`Cannot access platform.env.${key} in a prerenderable route`);
                        }
                    });
                }
                return { platform, prerenderPlatform: { env } };
            };
            return {
                async platform({ prerender }) {
                    emulated ??= await getEmulated();
                    return prerender ? emulated.prerenderPlatform : emulated.platform;
                }
            };
        }
    };
}



export default defineConfig({
    plugins: [tailwindcss(), sveltekit({
            preprocess: vitePreprocess(),
            adapter: withDevPlatform(
                adapter({
                    fallback: 'spa',
                    routes: {
                        include: ['/*'],
                        exclude: ['<all>']
                    },
                    platformProxy
                })
            )
        }), devtoolsJson()],
    define: { __APP_VERSION__: JSON.stringify(pkg.version) },

    resolve: {
        alias: [
            {
                find: /^shared-ui\/(.*)$/,
                replacement: `${resolve(__dirname, '../shared-ui/src')}/$1`
            },
            {
                find: 'shared-ui',
                replacement: resolve(__dirname, '../shared-ui/src/index.ts')
            },
            {
                find: 'multiplayer-framework/shared',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/shared/index.js')
            },
            {
                find: 'multiplayer-framework/client',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/client/index.js')
            },
            {
                find: 'multiplayer-framework/server',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/server/index.js')
            },
            {
                find: 'multiplayer-framework/worker',
                replacement: resolve(__dirname, '../multiplayer-framework/dist/worker/index.js')
            }
        ]
    },

    build: { rolldownOptions: { external: ['node:async_hooks'] } },

    test: {
        include: ['src/**/*.{test,spec}.{js,ts}'],
        // Monte Carlo singularity timeline / full-sim balance suite — run via `npm run test:balance`
        exclude: ['**/techTreeBalance.test.ts'],
        environment: 'node',
        globals: true
    }
});
