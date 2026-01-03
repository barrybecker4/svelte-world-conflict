// See https://svelte.dev/docs/kit/types#app.d.ts

declare global {
    const __APP_VERSION__: string;

    namespace App {
        interface Error {}
        interface Locals {}
        interface PageData {}
        interface PageState {}
        interface Platform {
            env: {
                INTO_THE_SINGULARITY_KV: {
                    get(key: string): Promise<string | null>;
                    put(key: string, value: string): Promise<void>;
                    delete(key: string): Promise<void>;
                    list(options?: { prefix?: string }): Promise<{ keys: Array<{ name: string }> }>;
                };
                GAME_ROOM: {
                    idFromName(name: string): DurableObjectId;
                    get(id: DurableObjectId): DurableObjectStub;
                };
                WEBSOCKET_HIBERNATION_SERVER: {
                    idFromName(name: string): any;
                    get(id: any): any;
                };
            };
            context: {
                waitUntil(promise: Promise<any>): void;
            };
            caches: CacheStorage & { default: Cache };
        }
    }
}

export {};

