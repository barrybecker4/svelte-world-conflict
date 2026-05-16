declare global {
    function $state<T>(initial?: T): T;
    function $derived<T>(expression: T): T;
    namespace $derived {
        function by<T>(fn: () => T): T;
    }
    function $effect(fn: () => void | (() => void)): void;
    function $props<T>(): T;
    function $bindable<T>(fallback?: T): T;

    namespace App {
        interface Error {}
        interface Locals {}
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                DND_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                SESSION_WORKER_URL?: string;
            };
            context: {
                waitUntil(promise: Promise<unknown>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }
}

export {};
