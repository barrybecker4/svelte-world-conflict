/**
 * Svelte 5 runes and svelteHTML - ambient declarations so type-checking sees them in .svelte files.
 * Required for library packages that don't use .svelte-kit. Full types from svelte at compile time.
 */
declare global {
    function $props(): any;
    function $state<T>(initial: T): T;
    function $state<T>(): T | undefined;
    namespace $state {
        function raw<T>(initial: T): T;
        function raw<T>(): T | undefined;
        function snapshot<T>(state: T): T;
    }
    function $derived<T>(expression: T): T;
    namespace $derived {
        function by<T>(fn: () => T): T;
    }
    function $effect(fn: () => void | (() => void)): void;
    namespace $effect {
        function pre(fn: () => void | (() => void)): void;
        function root(fn: () => void | (() => void)): () => void;
        function tracking(): boolean;
    }
    function $bindable<T>(fallback?: T): T;

    namespace svelteHTML {
        function mapElementTag<K extends keyof ElementTagNameMap>(tag: K): ElementTagNameMap[K];
        function mapElementTag<K extends keyof SVGElementTagNameMap>(tag: K): SVGElementTagNameMap[K];
        function mapElementTag(tag: unknown): unknown;
        function createElement(element: unknown, attrs: unknown): unknown;
        function createElement(element: unknown, attrsEnhancers: unknown, attrs: unknown): unknown;
    }
}

export {};
