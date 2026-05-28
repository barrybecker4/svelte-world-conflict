import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { Plugin } from "vite";
import type { StorybookConfig } from '@storybook/svelte-vite';

const storybookDir = dirname(fileURLToPath(import.meta.url));
const svelteConfigFile = resolve(storybookDir, '../svelte.config.js');

/** Storybook's PreviewRender uses Svelte 5 runes; legacy compile causes "Cannot access 'props' before initialization". */
function forceStorybookSvelteRunes(): Plugin {
    return {
        name: 'storybook-force-svelte-runes',
        configResolved(resolved) {
            for (const plugin of resolved.plugins) {
                if (!plugin || typeof plugin !== 'object' || plugin.name !== 'vite-plugin-svelte') {
                    continue;
                }
                const api = plugin.api as { options?: Record<string, unknown> } | undefined;
                if (!api?.options) {
                    continue;
                }
                api.options.configFile = svelteConfigFile;
                api.options.prebundleSvelteLibraries = false;
                api.options.compilerOptions = {
                    ...(api.options.compilerOptions as Record<string, unknown>),
                    runes: true
                };
                api.options.dynamicCompileOptions = () => ({ runes: true });
            }
        }
    };
}

const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(js|jsx|ts|tsx|svelte)'],
    addons: [getAbsolutePath("@storybook/addon-links"), getAbsolutePath("@storybook/addon-docs")],

    framework: {
        name: getAbsolutePath("@storybook/svelte-vite"),
        options: {}
    },

    async viteFinal(config) {
        config.resolve = {
            ...config.resolve,
            dedupe: ['svelte']
        };

        config.server = {
            ...config.server,
            fs: {
                ...config.server?.fs,
                allow: ['..', '../..']
            }
        };

        // Compile Storybook's Svelte 5 renderer on demand (not via optimizeDeps prebundle).
        config.optimizeDeps = {
            ...config.optimizeDeps,
            exclude: [...(config.optimizeDeps?.exclude ?? []), '@storybook/svelte']
        };

        config.plugins = [...(config.plugins ?? []), forceStorybookSvelteRunes()];

        return config;
    },

    typescript: {
        check: false
    }
};

export default config;

function getAbsolutePath(value: string): any {
    return dirname(fileURLToPath(import.meta.resolve(`${value}/package.json`)));
}
