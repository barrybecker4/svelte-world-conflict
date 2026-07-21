<script lang="ts">
    interface Props {
        name: string;
        class?: string;
    }

    let { name, class: className = '' }: Props = $props();
</script>

<span class="truncated-name {className}" title={name}>{name}</span>

<style>
    .truncated-name {
        flex: 1 1 0%;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
