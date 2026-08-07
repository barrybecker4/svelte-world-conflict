<script lang="ts">
    import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';
    import { visibleChatForSlot } from '@mastery-quest/game-core/visibility';
    import { tick } from 'svelte';

    interface StreamingMsg {
        content: string;
        broadcast: boolean;
        imageUrl?: string;
        complete?: boolean;
    }

    interface Props {
        game: MasteryQuestGameRecord;
        mySlotIndex: number;
        streamingMsg: StreamingMsg | null;
        broadcastStreamingMsg: StreamingMsg | null;
        onSend: (text: string) => void;
        onRaiseHand: () => void;
        disabled?: boolean;
    }

    let {
        game,
        mySlotIndex,
        streamingMsg,
        broadcastStreamingMsg,
        onSend,
        onRaiseHand,
        disabled = false
    }: Props = $props();

    let input = $state('');
    let chatEl = $state<HTMLElement | null>(null);

    const messages = $derived(visibleChatForSlot(game, mySlotIndex));

    function submit() {
        const text = input.trim();
        if (!text || disabled) return;
        onSend(text);
        input = '';
    }

    $effect(() => {
        void messages;
        void streamingMsg;
        void broadcastStreamingMsg;
        tick().then(() => {
            if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;
        });
    });
</script>

<section class="teacher-chat">
    <div class="chat-messages" bind:this={chatEl}>
        {#each messages as msg (msg.id)}
            <div
                class="chat-msg"
                class:teacher={msg.role === 'teacher'}
                class:student={msg.role === 'student'}
                class:broadcast={msg.broadcast}
                class:individual={!msg.broadcast && msg.role === 'teacher'}
            >
                {#if msg.broadcast && msg.role === 'teacher'}
                    <span class="msg-label broadcast-label">To everyone</span>
                {:else if msg.role === 'teacher'}
                    <span class="msg-label individual-label">To you</span>
                {/if}
                <p class="msg-content">{msg.content}</p>
                {#if msg.imageUrl}
                    <img src={msg.imageUrl} alt="Concept diagram" class="concept-image" />
                {/if}
            </div>
        {/each}

        <!-- Active broadcast stream -->
        {#if broadcastStreamingMsg && broadcastStreamingMsg.content}
            <div class="chat-msg teacher broadcast streaming">
                <span class="msg-label broadcast-label">To everyone</span>
                <p class="msg-content">{broadcastStreamingMsg.content}<span class="cursor">|</span></p>
            </div>
        {/if}

        <!-- Active individual stream -->
        {#if streamingMsg && streamingMsg.content}
            <div class="chat-msg teacher individual streaming">
                <span class="msg-label individual-label">To you</span>
                <p class="msg-content">{streamingMsg.content}<span class="cursor">|</span></p>
                {#if streamingMsg.imageUrl}
                    <img src={streamingMsg.imageUrl} alt="Concept diagram" class="concept-image" />
                {/if}
            </div>
        {/if}

        <div class="chat-input-row">
            <input
                bind:value={input}
                placeholder="Type your answer or question…"
                class="chat-input"
                onkeydown={e => e.key === 'Enter' && !e.shiftKey && submit()}
                {disabled}
                data-testid="chat-input"
            />
            <button class="send-btn" onclick={submit} disabled={disabled || !input.trim()} type="button">
                Send
            </button>
            <button
                class="hand-btn"
                onclick={onRaiseHand}
                {disabled}
                title="Raise hand — ask for help"
                type="button"
                data-testid="raise-hand-btn">✋</button
            >
        </div>
    </div>
</section>

<style>
    .teacher-chat {
        display: flex;
        flex-direction: column;
        flex: 1;
        min-height: 0;
        background: oklch(0.13 0.01 240);
        border: 1px solid oklch(0.23 0.02 240);
        border-radius: 0.5rem;
        overflow: hidden;
    }
    .chat-messages {
        flex: 1;
        overflow-y: auto;
        padding: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.625rem;
        scroll-behavior: smooth;
    }
    .chat-msg {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        max-width: 90%;
    }
    .chat-msg.student {
        align-self: flex-end;
        background: oklch(0.22 0.06 210);
        border-radius: 0.5rem;
        padding: 0.5rem 0.75rem;
    }
    .chat-msg.teacher {
        align-self: flex-start;
    }
    .msg-label {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        padding: 0.1rem 0.4rem;
        border-radius: 0.25rem;
        display: inline-block;
        width: fit-content;
    }
    .broadcast-label {
        background: oklch(0.28 0.08 270);
        color: oklch(0.82 0.12 270);
        border-left: 3px solid oklch(0.55 0.18 270);
    }
    .individual-label {
        background: oklch(0.22 0.06 210);
        color: oklch(0.8 0.12 210);
        border-left: 3px solid oklch(0.55 0.18 210);
    }
    .msg-content {
        font-size: 0.875rem;
        color: oklch(0.88 0.02 240);
        line-height: 1.5;
        white-space: pre-wrap;
        margin: 0;
    }
    .chat-msg.student .msg-content {
        color: oklch(0.92 0.05 210);
    }
    .concept-image {
        max-width: 280px;
        border-radius: 0.375rem;
        margin-top: 0.375rem;
        border: 1px solid oklch(0.3 0.02 240);
    }
    @keyframes blink {
        0%,
        100% {
            opacity: 1;
        }
        50% {
            opacity: 0;
        }
    }
    .cursor {
        animation: blink 1s infinite;
    }
    .chat-input-row {
        display: flex;
        gap: 0.375rem;
        width: 100%;
        margin-top: 0.25rem;
        flex-shrink: 0;
    }
    .chat-input {
        flex: 1;
        background: oklch(0.18 0.01 240);
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        padding: 0.5rem 0.75rem;
        font-size: 0.875rem;
        color: oklch(0.9 0.02 240);
    }
    .chat-input:disabled {
        opacity: 0.5;
    }
    .send-btn {
        padding: 0.5rem 1rem;
        background: oklch(0.55 0.18 210);
        border: none;
        border-radius: 0.375rem;
        color: white;
        font-size: 0.875rem;
        font-weight: 600;
        cursor: pointer;
    }
    .send-btn:hover:not(:disabled) {
        background: oklch(0.62 0.2 210);
    }
    .send-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
    .hand-btn {
        padding: 0.4rem 0.6rem;
        background: oklch(0.22 0.06 60);
        border: 1px solid oklch(0.38 0.1 60);
        border-radius: 0.375rem;
        font-size: 1rem;
        cursor: pointer;
        line-height: 1;
    }
    .hand-btn:hover:not(:disabled) {
        background: oklch(0.3 0.1 60);
    }
    .hand-btn:disabled {
        opacity: 0.4;
        cursor: not-allowed;
    }
</style>
