<script lang="ts">
    import IconButton from './IconButton.svelte';

    interface Props {
        onclick?: (event: MouseEvent) => void;
        title?: string;
    }

    let { onclick, title = 'Send feedback: report a bug or request a feature' }: Props = $props();
</script>

<!-- Not a speech bubble: players read that as in-game chat, which no game has. -->
<IconButton {onclick} {title} aria-label={title} variant="default" size="md" data-testid="feedback-btn">📝</IconButton>
