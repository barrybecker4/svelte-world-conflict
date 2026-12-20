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
    persist: { path: '.wrangler/tank-battle-state' }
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
                    routes: {
                        include: ['/*'],
                        exclude: ['<all>']
                    },
                    platformProxy
                })
            )
        })],
    define: {
        __APP_VERSION__: JSON.stringify(pkg.version)
    },
    server: {
        ...(process.env.PW_E2E === '1'
            ? { hmr: false }
            : {
                  watch: {
                      ignored: [
                          '**/playwright-report/**',
                          '**/test-results/**',
                          '**/.wrangler/**',
                          '**/blob-report/**',
                          '**/tests/**'
                      ]
                  }
              })
    },
    resolve: {
        alias: {
            'multiplayer-framework/shared': resolve(__dirname, '../multiplayer-framework/dist/shared/index.js'),
            'multiplayer-framework/client': resolve(__dirname, '../multiplayer-framework/dist/client/index.js'),
            'multiplayer-framework/server': resolve(__dirname, '../multiplayer-framework/dist/server/index.js'),
            'multiplayer-framework/worker/tickRoomHost': resolve(
                __dirname,
                '../multiplayer-framework/dist/worker/tickRoomHost/index.js'
            ),
            'multiplayer-framework/worker': resolve(__dirname, '../multiplayer-framework/dist/worker/index.js'),
            'shared-ui': resolve(__dirname, '../shared-ui/src/index.ts')
        }
    },
    build: {
        rolldownOptions: {
            external: ['node:async_hooks']
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}'],
        environment: 'node',
        globals: true
    }
});
