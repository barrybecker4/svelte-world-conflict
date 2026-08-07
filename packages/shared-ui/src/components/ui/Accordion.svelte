<script lang="ts">
    import { setContext, type Snippet } from 'svelte';
    import { ACCORDION_CONTEXT_KEY, type AccordionContext } from './accordionContext';

    interface Props {
        /** Id of the currently expanded item. Only one item is open at a time. */
        value?: string | null;
        customClass?: string;
        children?: Snippet;
    }

    let { value = $bindable(null as string | null), customClass = '', children }: Props = $props();

    const ctx: AccordionContext = {
        get openId() {
            return value;
        },
        toggle(id: string) {
            value = value === id ? null : id;
        }
    };

    setContext(ACCORDION_CONTEXT_KEY, ctx);
</script>

<div class={['accordion', customClass].filter(Boolean).join(' ')} data-testid="accordion">
    {@render children?.()}
</div>

<style>
    .accordion {
        display: flex;
        flex-direction: column;
        gap: var(--space-3);
    }
</style>
