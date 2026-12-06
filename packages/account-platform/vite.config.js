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
    // Match `wrangler pages dev --persist-to ../../.wrangler/local-sso`, which
    // stores KV under that directory's `v3` folder. getPlatformProxy does not
    // append v3 itself.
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
    resolve: {
        alias: {
            'multiplayer-framework/shared': resolve(__dirname, '../multiplayer-framework/dist/shared/index.js'),
            'multiplayer-framework/server': resolve(__dirname, '../multiplayer-framework/dist/server/index.js'),
            'shared-ui': resolve(__dirname, '../shared-ui/src/index.ts')
        }
    },
    // Vite's SSR prebundle of @sveltejs/kit copies the Redirect class. `redirect()`
    // then fails `instanceof Redirect` and sign-in renders as 500.
    ssr: {
        optimizeDeps: {
            exclude: ['@sveltejs/kit']
        }
    },
    test: {
        include: ['src/**/*.{test,spec}.{js,ts}'],
        environment: 'node'
    },
    server: {
        port: 5190,
        // Wrangler pages dev fetches the proxy on IPv6 localhost only.
        host: 'localhost'
    }
});
