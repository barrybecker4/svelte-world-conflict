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
    title="Resign from Game?"
    message="Are you sure you want to resign? Your planets will become neutral and your fleets will be disbanded."
    subMessage="You'll still be able to watch the rest of the game."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    {onconfirm}
    {oncancel}
/>
