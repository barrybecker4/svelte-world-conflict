<script lang="ts">
    import IconButton from './IconButton.svelte';

    interface Props {
        onclick?: (event: MouseEvent) => void;
        title?: string;
    }

    let { onclick, title = 'Submit Feedback' }: Props = $props();
</script>

<IconButton {onclick} {title} variant="default" size="md">💬</IconButton>
