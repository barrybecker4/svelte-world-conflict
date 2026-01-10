<script lang="ts">
    interface Props {
        id: string;
        label: string;
        value: number;
        amount: string;
        onInput: () => void;
    }

    let { id, label, value, amount, onInput }: Props = $props();
</script>

<div>
    <div class="flex justify-between mb-2">
        <label for={id} class="text-sm font-medium">{label}: {value.toFixed(1)}%</label>
        <span class="text-sm text-gray-400">{amount}</span>
    </div>
    <input
        {id}
        type="range"
        min="0"
        max="100"
        step="0.1"
        bind:value
        oninput={onInput}
        class="w-full"
    />
</div>
