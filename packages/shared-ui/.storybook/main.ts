import type { StorybookConfig } from '@storybook/svelte-vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

const config: StorybookConfig = {
    stories: ['../src/**/*.stories.@(js|jsx|ts|tsx|svelte)'],
    addons: ['@storybook/addon-essentials', '@storybook/addon-interactions', '@storybook/addon-links'],
    framework: {
        name: '@storybook/svelte-vite',
        options: {}
    },
    docs: {
        autodocs: 'tag'
    },

    async viteFinal(config) {
        // Ensure proper module resolution in monorepo
        config.resolve = {
            ...config.resolve,
            dedupe: ['svelte']
        };

        // Allow file system access for monorepo
        config.server = {
            ...config.server,
            fs: {
                ...config.server?.fs,
                allow: ['..', '../..']
            }
        };

        // Fix for Vite 6 compatibility with Storybook virtual modules and HMR
        // Exclude Storybook's builder from optimization to prevent import analysis errors
        config.optimizeDeps = {
            ...config.optimizeDeps,
            exclude: ['@storybook/builder-vite']
        };

        // Configure build to handle virtual modules in HMR
        // This helps Vite properly process Storybook's virtual module paths
        config.build = {
            ...config.build,
            commonjsOptions: {
                ...config.build?.commonjsOptions,
                include: [/node_modules/]
            }
        };

        // Configure Svelte plugin with runes mode
        // Find and replace the Svelte plugin that Storybook's framework adds
        // to ensure runes mode is properly configured
        const existingPlugins = config.plugins || [];

        const sveltePluginIndex = existingPlugins.findIndex((p: any) => {
            // Handle both object and function plugin formats
            if (p && typeof p === 'object') {
                return p.name === 'vite-plugin-svelte';
            }
            if (typeof p === 'function') {
                return p.name === 'vite-plugin-svelte';
            }
            return false;
        });

        // Replace the Svelte plugin with our configured version that enables runes
        if (sveltePluginIndex >= 0) {
            existingPlugins[sveltePluginIndex] = svelte({
                // Use dynamicCompileOptions to conditionally enable runes mode
                // This allows @storybook/svelte components (Svelte 4) to work alongside our Svelte 5 components
                dynamicCompileOptions({ filename }: { filename: string }) {
                    if (filename.includes('node_modules')) {
                        return { runes: false };
                    }
                    return { runes: true };
                }
            });
        }

        // Find the index of the first Storybook plugin to insert our fix before it
        const storybookPluginIndex = existingPlugins.findIndex(
            (p: any) => p?.name?.includes('storybook') || (p?.name?.includes('vite:') && !p?.name?.includes('svelte'))
        );

        const virtualModuleFixPlugin = {
            name: 'storybook-virtual-module-fix',
            enforce: 'pre' as const,
            resolveId(id: string) {
                // Handle Storybook's virtual module paths that Vite 6's import analysis doesn't recognize
                // These are used in HMR code (import.meta.hot.accept('/virtual:/@storybook/builder-vite/storybook-stories.js'))
                // Vite 6's import analysis tries to statically resolve these string literals
                // By returning the id, we mark it as resolved for import analysis, but don't provide a load function
                // so Storybook's own plugins can handle the actual module loading
                if (id.startsWith('/virtual:/@storybook/builder-vite/')) {
                    // Return the id to mark it as resolved - this prevents the import analysis warning
                    // Storybook's plugins will handle the actual loading
                    return id;
                }
                return null;
            }
            // Intentionally no load function - let Storybook's plugins handle the actual module loading
        };

        if (storybookPluginIndex >= 0) {
            config.plugins = [
                ...existingPlugins.slice(0, storybookPluginIndex),
                virtualModuleFixPlugin,
                ...existingPlugins.slice(storybookPluginIndex)
            ];
        } else {
            config.plugins = [virtualModuleFixPlugin, ...existingPlugins];
        }

        return config;
    },

    typescript: {
        check: false
    }
};

export default config;
