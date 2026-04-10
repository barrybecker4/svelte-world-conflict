import { writable } from 'svelte/store';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export type ToastType = 'patent' | 'world' | 'tech' | 'macro' | 'deal' | 'policy';

export interface ToastItem {
    id: string;
    title?: string;
    message: string;
    variant: ToastVariant;
    duration: number;
    createdAt: number;
    toastType?: ToastType;
    imageUrl?: string;
    compact?: boolean;
}

export interface ToastOptions {
    title?: string;
    message: string;
    variant?: ToastVariant;
    duration?: number;
    toastType?: ToastType;
    imageUrl?: string;
    compact?: boolean;
}

const DEFAULT_DURATION_MS = 10000;

function generateId(): string {
    return `toast-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function createToastStore() {
    const { subscribe, update } = writable<ToastItem[]>([]);

    return {
        subscribe,
        push(options: ToastOptions): string {
            const id = generateId();
            const duration = options.duration ?? DEFAULT_DURATION_MS;
            const item: ToastItem = {
                id,
                title: options.title,
                message: options.message,
                variant: options.variant ?? 'info',
                duration,
                createdAt: Date.now(),
                toastType: options.toastType,
                imageUrl: options.imageUrl,
                compact: options.compact
            };
            update(list => [...list, item]);
            if (duration > 0 && typeof setTimeout !== 'undefined') {
                setTimeout(() => {
                    update(list => list.filter(t => t.id !== id));
                }, duration);
            }
            return id;
        },
        remove(id: string): void {
            update(list => list.filter(t => t.id !== id));
        }
    };
}

export const toastStore = createToastStore();

export function toast(options: ToastOptions): string {
    return toastStore.push(options);
}
