export const ACCORDION_CONTEXT_KEY = 'shared-ui:accordion';

export type AccordionContext = {
    /** Reactive open id — read as a property so Svelte tracks it across components. */
    readonly openId: string | null;
    toggle: (id: string) => void;
};
