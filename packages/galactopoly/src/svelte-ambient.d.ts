/**
 * Minimal ambient declarations for Svelte 5 runes and svelteHTML so the IDE
 * recognizes them when type-checking .svelte files without resolving the
 * svelte package (avoids "is not a module" in some TypeScript contexts).
 * Full types come from the svelte package at compile time.
 */
declare global {
    function $props(): any;
    function $state<T>(initial: T): T;
    function $state<T>(): T | undefined;
    function $derived<T>(expression: T): T;
    function $effect(fn: () => void | (() => void)): void;

    namespace svelteHTML {
        function mapElementTag<K extends keyof ElementTagNameMap>(tag: K): ElementTagNameMap[K];
        function mapElementTag<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K];
        function mapElementTag(tag: unknown): unknown;
        function createElement(element: unknown, attrs: unknown): unknown;
        function createElement(element: unknown, attrsEnhancers: unknown, attrs: unknown): unknown;
    }
}

export {};
