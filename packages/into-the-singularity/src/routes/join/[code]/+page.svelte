<script lang="ts">
    let { data } = $props();
</script>

<div class="p-6 text-center">
    <p role="alert">{data.message}</p>
    <a class="mt-4 inline-block underline" href="/">Back to lobby</a>
</div>
