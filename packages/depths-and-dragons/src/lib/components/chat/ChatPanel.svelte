<script lang="ts">
    import { tick } from 'svelte';
    import type { ChatMessage, Player } from '@dnd/game-core/types';
    import type { OocIntent } from '@dnd/game-core/chat/oocIntent';
    import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
    import { WWIK_SKILLS, type WwikSkill } from '@dnd/game-core/dice/skills';
    import { formatNarrativeModelLabel } from '@dnd/game-core/display/chat/modelLabel';
    import { sanitizeDmNarrationForPlayers } from '@dnd/game-core/display/narration/sanitizeDmNarrationForPlayers';
    import {
        chatAuthorLabel,
        chatAuthorSuffix,
        displayMessageText,
        visibleChatMessages
    } from '@dnd/game-core/display/chat/chatPanelDisplay';

    interface Props {
        messages: ChatMessage[];
        players?: Player[];
        dmModel?: string;
        streamingText?: string;
        disabled?: boolean;
        onSend: (
            text: string,
            kind: 'speech' | 'action' | 'ooc',
            movementIntent?: MovementIntent,
            oocIntent?: OocIntent
        ) => void;
    }

    let {
        messages,
        players = [],
        dmModel = '',
        streamingText = '',
        disabled = false,
        onSend
    }: Props = $props();

    let draft = $state('');
    let kind = $state<'speech' | 'action' | 'ooc'>('speech');
    let wwikOpen = $state(false);
    let wwikSkill = $state<WwikSkill>('History');
    let wwikTopic = $state('');

    function submit() {
        const text = draft.trim();
        if (!text || disabled) return;
        onSend(text, kind);
        draft = '';
    }

    function submitWwik() {
        if (disabled) return;
        const topic = wwikTopic.trim();
        const text = topic
            ? `What would I know about ${topic}?`
            : `What would I know? (${wwikSkill})`;
        onSend(text, 'ooc', undefined, {
            type: 'wwik',
            skill: wwikSkill,
            ...(topic ? { topic } : {})
        });
        wwikTopic = '';
        wwikOpen = false;
    }

    const streamingModelLabel = $derived(
        dmModel ? formatNarrativeModelLabel(dmModel) : null
    );

    const displayStreamingText = $derived(
        sanitizeDmNarrationForPlayers(streamingText, { streaming: true })
    );

    const visibleMessages = $derived(visibleChatMessages(messages));

    let logEl = $state<HTMLDivElement | undefined>();

    $effect(() => {
        messages.length;
        streamingText;
        void tick().then(() => {
            logEl?.scrollTo({ top: logEl.scrollHeight });
        });
    });
</script>

<div class="flex h-full min-h-0 flex-col rounded-lg border border-stone-700 bg-stone-900/80" data-testid="chat-panel">
    <div
        bind:this={logEl}
        class="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-3 text-sm"
        role="log"
    >
        {#each visibleMessages as m (m.id)}
            {@const suffix = chatAuthorSuffix(m, dmModel)}
            <div class={m.authorSlot === 'DM' ? 'text-amber-200/90' : 'text-stone-200'}>
                <span class="font-medium text-stone-400">{chatAuthorLabel(m, players)}</span>
                {#if suffix}
                    <span class="text-xs text-stone-500"> ({suffix})</span>
                {/if}
                <p class="mt-0.5 whitespace-pre-wrap">{displayMessageText(m)}</p>
            </div>
        {/each}
        {#if displayStreamingText}
            <div class="text-amber-200/70">
                <span class="font-medium text-stone-400">Game Master</span>
                {#if streamingModelLabel}
                    <span class="text-xs text-stone-500"> ({streamingModelLabel})</span>
                {/if}
                <p class="mt-0.5 whitespace-pre-wrap">{displayStreamingText}</p>
            </div>
        {/if}
    </div>
    {#if wwikOpen}
        <form
            class="flex shrink-0 flex-col gap-2 border-t border-stone-700 bg-stone-900/90 p-2"
            onsubmit={(e) => {
                e.preventDefault();
                submitWwik();
            }}
        >
            <p class="text-xs font-medium text-stone-400">What would I know?</p>
            <div class="flex flex-wrap gap-2">
                <select
                    bind:value={wwikSkill}
                    class="rounded bg-stone-800 px-2 py-1.5 text-xs text-stone-300"
                    {disabled}
                >
                    {#each WWIK_SKILLS as skill (skill)}
                        <option value={skill}>{skill}</option>
                    {/each}
                </select>
                <input
                    bind:value={wwikTopic}
                    class="min-w-0 flex-1 rounded bg-stone-800 px-3 py-1.5 text-sm text-stone-100"
                    placeholder="Topic (optional)"
                    {disabled}
                />
                <button
                    type="submit"
                    class="rounded bg-violet-900 px-3 py-1.5 text-xs font-medium text-violet-50 hover:bg-violet-800 disabled:opacity-50"
                    {disabled}
                >
                    Check
                </button>
                <button
                    type="button"
                    class="rounded px-2 py-1.5 text-xs text-stone-400 hover:text-stone-200"
                    {disabled}
                    onclick={() => {
                        wwikOpen = false;
                    }}
                >
                    Cancel
                </button>
            </div>
        </form>
    {/if}
    <form
        class="flex shrink-0 gap-2 border-t border-stone-700 p-2"
        onsubmit={(e) => {
            e.preventDefault();
            submit();
        }}
    >
        <button
            type="button"
            class="shrink-0 rounded border border-stone-600 bg-stone-800 px-2 py-2 text-xs text-stone-300 hover:bg-stone-700 disabled:opacity-50"
            title="What would I know?"
            {disabled}
            onclick={() => {
                wwikOpen = !wwikOpen;
            }}
        >
            WWIK
        </button>
        <select
            bind:value={kind}
            class="rounded bg-stone-800 px-2 text-xs text-stone-300"
            title={kind === 'ooc' ? 'Out Of Character Ask' : undefined}
            {disabled}
        >
            <option value="speech">Say</option>
            <option value="action">Action</option>
            <option value="ooc" title="Out Of Character Ask">OOC Ask</option>
        </select>
        <input
            bind:value={draft}
            class="min-w-0 flex-1 rounded bg-stone-800 px-3 py-2 text-sm text-stone-100"
            placeholder="What do you do?"
            data-testid="chat-input"
            {disabled}
        />
        <button
            type="submit"
            class="rounded bg-amber-800 px-4 py-2 text-sm font-medium text-amber-50 hover:bg-amber-700 disabled:opacity-50"
            data-testid="chat-send-btn"
            {disabled}
        >
            Send
        </button>
    </form>
</div>
