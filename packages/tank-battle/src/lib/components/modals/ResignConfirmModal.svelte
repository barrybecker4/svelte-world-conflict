<script lang="ts">
    import { ConfirmationModal } from 'shared-ui';

    interface Props {
        isOpen?: boolean;
        onconfirm?: () => void;
        oncancel?: () => void;
    }

    let { isOpen = false, onconfirm, oncancel }: Props = $props();
</script>

<ConfirmationModal
    {isOpen}
    title="Resign from Battle?"
    message="Are you sure you want to resign? Your tank will be destroyed."
    subMessage="You'll still be able to watch the rest of the battle."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    {onconfirm}
    {oncancel}
/>
