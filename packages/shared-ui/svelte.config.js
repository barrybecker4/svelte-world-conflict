/** @type {import('@sveltejs/kit').Config} */
const config = {
    compilerOptions: {
        runes: true
    },
    vitePlugin: {
        // Avoid prebundling @storybook/svelte with wrong compile options (breaks PreviewRender).
        prebundleSvelteLibraries: false
    }
};

export default config;
