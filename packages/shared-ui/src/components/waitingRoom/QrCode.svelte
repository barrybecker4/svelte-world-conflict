<script lang="ts">
    import { renderSVG } from 'uqr';

    interface Props {
        /** Payload encoded in the QR (usually the invite URL). */
        value: string;
        /** CSS pixel size of the SVG. */
        size?: number;
        label?: string;
    }

    let { value, size = 148, label = 'Scan to join' }: Props = $props();

    const svg = $derived(
        value
            ? renderSVG(value, {
                  ecc: 'M',
                  border: 1,
                  pixelSize: 4,
                  whiteColor: '#0f172a',
                  blackColor: '#e2e8f0'
              })
            : ''
    );
</script>

{#if svg}
    <figure class="qr" style="--qr-size: {size}px">
        <!-- eslint-disable-next-line svelte/no-at-html-tags -->
        {@html svg}
        <figcaption>{label}</figcaption>
    </figure>
{/if}

<style>
    .qr {
        margin: 0;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.35rem;
    }

    .qr :global(svg) {
        width: var(--qr-size);
        height: var(--qr-size);
        border-radius: 8px;
        background: #0f172a;
    }

    figcaption {
        font-size: 0.7rem;
        color: var(--text-tertiary);
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }
</style>
