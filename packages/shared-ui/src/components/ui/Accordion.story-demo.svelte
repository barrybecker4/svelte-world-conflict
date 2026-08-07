<script lang="ts">
    import Accordion from './Accordion.svelte';
    import AccordionItem from './AccordionItem.svelte';

    interface Props {
        value?: string | null;
    }

    let { value = $bindable('topic' as string | null) }: Props = $props();
</script>

<div class="demo">
    <Accordion bind:value>
        <AccordionItem id="topic" title="Topic">
            <p>Choose a preset or enter a custom topic, then generate sub-skills.</p>
        </AccordionItem>
        <AccordionItem id="classroom" title="Classroom">
            <p>Set host name, max students, expiration, and visibility.</p>
        </AccordionItem>
        <AccordionItem id="teacher" title="Teacher Settings">
            <p>Teaching style, mastery threshold, and progress options.</p>
        </AccordionItem>
    </Accordion>
    <p class="demo-status">Open: {value ?? '(none)'}</p>
</div>

<style>
    .demo {
        max-width: 28rem;
        padding: var(--space-4);
        color: var(--text-secondary);
    }

    .demo p {
        margin: 0;
        font-size: var(--text-sm);
        line-height: 1.5;
    }

    .demo-status {
        margin-top: var(--space-4) !important;
        color: var(--text-tertiary);
        font-size: var(--text-xs) !important;
    }
</style>
