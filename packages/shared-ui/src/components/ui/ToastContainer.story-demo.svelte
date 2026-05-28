<script lang="ts">
    import { onMount } from 'svelte';
    import ToastContainer from './ToastContainer.svelte';
    import { toast } from '../../stores/toast';

    onMount(() => {
        toast({
            title: 'Patent filed',
            message: 'Quantum routing — priority date recorded.',
            variant: 'success',
            toastType: 'patent',
            duration: 0
        });
        toast({
            message: 'Connection restored.',
            variant: 'info',
            duration: 0
        });
    });
</script>

<ToastContainer />
