<script lang="ts">
    import '../app.css';
    import { AppRootLayout } from 'shared-ui';

    let { children } = $props();
</script>

<AppRootLayout>{@render children()}</AppRootLayout>
