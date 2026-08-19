<script lang="ts">
    import { FloatingTextMessage } from 'shared-ui';

    export interface StealFloatingText {
        id: string;
        x: number;
        y: number;
        text: string;
        color: string;
    }

    interface Props {
        texts: StealFloatingText[];
    }

    let { texts }: Props = $props();
</script>

{#each texts as text (text.id)}
    <FloatingTextMessage x={text.x} y={text.y} text={text.text} color={text.color} />
{/each}
