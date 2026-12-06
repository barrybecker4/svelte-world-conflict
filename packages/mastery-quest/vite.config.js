import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import tailwindcss from '@tailwindcss/vite';
import adapter from '@sveltejs/adapter-cloudflare';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { getPlatformProxy } from 'wrangler';
import { defineConfig } from 'vitest/config';

const __dirname = dirname(fileURLToPath(import.meta.url));

const platformProxy = {
    configPath: 'wrangler.toml',
    // `wrangler pages dev --persist-to <dir>` stores KV under `<dir>/v3`.
    // getPlatformProxy uses this path as the root, so it must already end in v3.
    // Otherwise account-platform (Wrangler) and this Vite port keep separate
    // sessions and /login 302s forever.
    persist: { path: resolve(__dirname, '../../.wrangler/local-sso/v3') }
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
    resolve: {
        alias: [
            { find: 'multiplayer-framework/shared', replacement: resolve(__dirname, '../multiplayer-framework/dist/shared/index.js') },
            { find: 'multiplayer-framework/client', replacement: resolve(__dirname, '../multiplayer-framework/dist/client/index.js') },
            { find: 'multiplayer-framework/server', replacement: resolve(__dirname, '../multiplayer-framework/dist/server/index.js') },
            { find: 'multiplayer-framework/worker', replacement: resolve(__dirname, '../multiplayer-framework/dist/worker/index.js') },
            { find: 'shared-ui', replacement: resolve(__dirname, '../shared-ui/src/index.ts') },
            { find: /^@mastery-quest\/game-core$/, replacement: resolve(__dirname, '../mastery-quest-core/src/index.ts') },
            { find: /^@mastery-quest\/game-core\/(.*)$/, replacement: resolve(__dirname, '../mastery-quest-core/src') + '/$1' }
        ]
    },
    // Vite's SSR prebundle of @sveltejs/kit copies the Redirect class. `redirect()`
    // then fails `instanceof Redirect` inside Kit and /configure renders as 500.
    ssr: {
        optimizeDeps: {
            exclude: ['@sveltejs/kit']
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}', 'worker/**/*.{test,spec}.{js,ts}'],
        environment: 'node'
    }
});
