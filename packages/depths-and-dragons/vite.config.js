import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { getPlatformProxy } from 'wrangler';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync('./package.json', 'utf-8'));

const platformProxy = {
    configPath: 'wrangler.toml',
    persist: { path: '.wrangler/depths-state' }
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
    plugins: [
        tailwindcss(),
        sveltekit({
            preprocess: vitePreprocess(),
            adapter: withDevPlatform(
                adapter({
                    routes: {
                        include: ['/*'],
                        exclude: ['<all>']
                    },
                    platformProxy
                })
            )
        })
    ],
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    resolve: {
        alias: [
            {
                find: /^@dnd\/game-core\/data\/(.*)/,
                replacement: resolve(__dirname, '../dnd-game-core/data/$1')
            },
            {
                find: /^@dnd\/game-core\/(.*)/,
                replacement: resolve(__dirname, '../dnd-game-core/src/$1')
            },
            {
                find: '@dnd/game-core',
                replacement: resolve(__dirname, '../dnd-game-core/src/index.ts')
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
            },
            {
                find: 'shared-ui',
                replacement: resolve(__dirname, '../shared-ui/src/index.ts')
            }
        ]
    },
    test: {
        include: [
            'src/**/*.{test,spec}.{js,ts}',
            'worker/**/*.{test,spec}.{js,ts}',
            'scripts/**/*.{test,spec}.{js,ts}',
            '../dnd-game-core/src/**/*.{test,spec}.{js,ts}',
            '../dnd-game-core/src/__tests__/**/*.{test,spec}.{js,ts}'
        ],
        environment: 'node'
    }
});
