/** @type {import('@sveltejs/vite-plugin-svelte').Options} */
const config = {
    compilerOptions: {
        runes: true
    },
    vitePlugin: {
        // Storybook ships Svelte 4 internals in node_modules; app components use runes.
        dynamicCompileOptions({ filename }) {
            if (filename.includes('node_modules')) {
                return { runes: false };
            }
            return { runes: true };
        }
    }
};

export default config;
