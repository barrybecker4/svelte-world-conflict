/**
 * Ensures Svelte 5 globals are in scope for type-checking. Needed because the svelte
 * types file is patched to be a module (export {}), so its top-level declare function
 * runes are no longer global. Also provides svelteHTML for template type-checking.
 */
declare global {
    function $state<T>(initial: T): T;
    function $state<T>(): T | undefined;
    function $derived<T>(expression: T): T;
    function $props(): any;
    function $effect(fn: () => void | (() => void)): void;

    namespace svelteHTML {
        function mapElementTag<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K];
        function mapElementTag<K extends keyof ElementTagNameMap>(tag: K): ElementTagNameMap[K];
        function mapElementTag(tag: unknown): any;
        function createElement(element: unknown, attrs: unknown): any;
    }
}

export {};
