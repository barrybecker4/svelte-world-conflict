import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import type { StorybookConfig } from '@storybook/svelte-vite';

const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(js|jsx|ts|tsx|svelte)'],
    addons: [getAbsolutePath('@storybook/addon-links'), getAbsolutePath('@storybook/addon-docs')],

    framework: {
        name: getAbsolutePath('@storybook/svelte-vite'),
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
