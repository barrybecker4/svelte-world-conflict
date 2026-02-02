/**
 * Shim for 'svelte' and 'svelte/store' so TypeScript resolves them without
 * loading the main svelte types file (which triggers "is not a module" in
 * some contexts). Used only for IDE type-checking; build uses real svelte.
 */
declare module 'svelte' {
    export function onMount(fn: () => void | (() => void) | Promise<void | (() => void)>): void;
    export function onDestroy(fn: () => void): void;
}

declare module 'svelte/store' {
    export function get<T>(store: { subscribe: (run: (value: T) => void) => (() => void) }): T;
}
