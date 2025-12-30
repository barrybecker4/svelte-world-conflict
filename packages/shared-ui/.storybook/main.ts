import type { StorybookConfig } from '@storybook/svelte-vite';

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(js|jsx|ts|tsx|svelte)'],
  addons: [
    '@storybook/addon-essentials',
    '@storybook/addon-interactions',
    '@storybook/addon-links',
  ],
  framework: {
    name: '@storybook/svelte-vite',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },

  async viteFinal(config) {
    // Ensure proper module resolution in monorepo
    config.resolve = {
      ...config.resolve,
      dedupe: ['svelte'],
    };
    
    // Allow file system access for monorepo
    config.server = {
      ...config.server,
      fs: {
        ...config.server?.fs,
        allow: ['..', '../..'],
      },
    };
    
    // Fix for Vite 6 compatibility with Storybook virtual modules and HMR
    // Exclude Storybook's builder from optimization to prevent import analysis errors
    config.optimizeDeps = {
      ...config.optimizeDeps,
      exclude: ['@storybook/builder-vite'],
    };
    
    // Configure build to handle virtual modules in HMR
    // This helps Vite properly process Storybook's virtual module paths
    config.build = {
      ...config.build,
      commonjsOptions: {
        ...config.build?.commonjsOptions,
        include: [/node_modules/],
      },
    };
    
    // Add custom plugin to handle Storybook virtual modules in Vite 6
    // This prevents the "Failed to resolve" warning for virtual module paths in HMR
    // The issue is that Vite 6's import analysis tries to statically analyze the virtual module
    // path used in HMR code (import.meta.hot.accept('/virtual:/@storybook/builder-vite/storybook-stories.js'))
    // We need to intercept and handle these virtual modules before import analysis runs
    const existingPlugins = config.plugins || [];
    
    // Find the index of the first Storybook plugin to insert our fix before it
    const storybookPluginIndex = existingPlugins.findIndex(
      (p: any) => p?.name?.includes('storybook') || p?.name?.includes('vite:')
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
      },
      // Intentionally no load function - let Storybook's plugins handle the actual module loading
    };
    
    if (storybookPluginIndex >= 0) {
      config.plugins = [
        ...existingPlugins.slice(0, storybookPluginIndex),
        virtualModuleFixPlugin,
        ...existingPlugins.slice(storybookPluginIndex),
      ];
    } else {
      config.plugins = [virtualModuleFixPlugin, ...existingPlugins];
    }
    
    return config;
  },

  typescript: {
    check: false,
  },
};

export default config;
