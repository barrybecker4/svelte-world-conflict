<script lang="ts">
    import { Modal } from 'shared-ui';
    import { CONTROLS_REFERENCE } from '#lib/game/ui/controlsReference.js';

    interface Props {
        open: boolean;
        onClose: () => void;
    }

    let { open, onClose }: Props = $props();
</script>

<Modal isOpen={open} title="Controls" width="560px" height="auto" onclose={onClose}>
    <div class="controls-help" data-testid="controls-help">
        {#each CONTROLS_REFERENCE as section (section.title)}
            <section>
                <h3>{section.title}</h3>
                <dl>
                    {#each section.entries as entry (entry.keys)}
                        <dt>
                            <kbd>{entry.keys}</kbd>
                            {#if entry.touch}<span class="touch">Touch: {entry.touch}</span>{/if}
                        </dt>
                        <dd>{entry.action}</dd>
                    {/each}
                </dl>
            </section>
        {/each}
    </div>
</Modal>

<style>
    .controls-help {
        display: flex;
        flex-direction: column;
        gap: 0.9rem;
        max-height: 70vh;
        overflow-y: auto;
    }
    h3 {
        margin: 0 0 0.35rem;
        font-size: 0.8rem;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        color: var(--text-accent);
    }
    dl {
        display: grid;
        grid-template-columns: minmax(9rem, 2fr) 3fr;
        gap: 0.35rem 0.75rem;
        margin: 0;
    }
    dt {
        display: flex;
        flex-direction: column;
        gap: 0.1rem;
    }
    dd {
        margin: 0;
        color: var(--text-secondary);
        font-size: var(--text-sm);
    }
    kbd {
        font-family: inherit;
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--text-primary);
    }
    .touch {
        font-size: var(--text-xs);
        color: var(--text-tertiary);
    }
    @media (max-width: 480px) {
        dl {
            grid-template-columns: 1fr;
        }
        dd {
            margin-bottom: 0.35rem;
        }
    }
</style>
