/// <reference types="vite/client" />
/// <reference path="./svelte-runes.d.ts" />

declare module '*.svelte' {
    import type { Component } from 'svelte';
    const component: Component;
    export default component;
}

interface ImportMetaEnv {
    readonly VITE_ADSENSE_PUBLISHER_ID?: string;
    readonly VITE_ADSENSE_ENABLED?: string;
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}

declare global {
    interface Window {
        adsbygoogle?: any[];
        __APP_VERSION__?: string;
    }

    /** Injected by each game's Vite `define` from package.json version. */
    const __APP_VERSION__: string | undefined;
}
