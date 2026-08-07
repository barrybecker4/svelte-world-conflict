<script lang="ts">
    import type { MasteryQuestGameRecord, StudentMessageKind, TeachingMessage } from '@mastery-quest/game-core/types';
    import { visibleChatForSlot } from '@mastery-quest/game-core/visibility';
    import { tick, untrack } from 'svelte';

    interface StreamingMsg {
        id?: string;
        content: string;
        broadcast: boolean;
        imageUrl?: string;
        complete?: boolean;
    }

    interface PendingMessage {
        id: string;
        content: string;
        studentKind: StudentMessageKind;
    }

    type DisplayRow =
        | { kind: 'message'; msg: TeachingMessage }
        | { kind: 'pending'; pending: PendingMessage };

    interface Props {
        game: MasteryQuestGameRecord;
        mySlotIndex: number;
        streamingMsg: StreamingMsg | null;
        broadcastStreamingMsg: StreamingMsg | null;
        onSend: (text: string, kind: StudentMessageKind) => void;
        disabled?: boolean;
    }

    let {
        game,
        mySlotIndex,
        streamingMsg,
        broadcastStreamingMsg,
        onSend,
        disabled = false
    }: Props = $props();

    let input = $state('');
    let mode = $state<StudentMessageKind>('answer');
    let chatEl = $state<HTMLElement | null>(null);
    let inputEl = $state<HTMLInputElement | null>(null);
    let pending = $state<PendingMessage[]>([]);
    /** Tracks prior disabled so we focus on true→false (incl. first enable). */
    let prevDisabled = true;

    const committed = $derived(visibleChatForSlot(game, mySlotIndex));

    /**
     * Single keyed list: committed history, then optimistic student sends, then
     * in-flight teacher streams (by stable message id). When the stream commits,
     * the same id moves from overlay → history without remounting / reformatting.
     */
    const rows = $derived.by((): DisplayRow[] => {
        const list: DisplayRow[] = committed.map(msg => ({ kind: 'message', msg }));
        const ids = new Set(committed.map(m => m.id));

        for (const p of pending) {
            list.push({ kind: 'pending', pending: p });
        }

        const appendStream = (stream: StreamingMsg | null) => {
            if (!stream?.content || !stream.id || ids.has(stream.id)) return;
            list.push({
                kind: 'message',
                msg: {
                    id: stream.id,
                    role: 'teacher',
                    content: stream.content,
                    broadcast: stream.broadcast,
                    targetSlot: stream.broadcast ? null : mySlotIndex,
                    imageUrl: stream.imageUrl,
                    timestamp: Date.now()
                }
            });
            ids.add(stream.id);
        };

        appendStream(broadcastStreamingMsg);
        appendStream(streamingMsg);
        return list;
    });

    const activeStreamIds = $derived(
        new Set(
            [broadcastStreamingMsg, streamingMsg]
                .filter((s): s is StreamingMsg => !!s?.id && !!s.content && !s.complete)
                .map(s => s.id as string)
        )
    );

    $effect(() => {
        const confirmed = new Set(
            committed.filter(m => m.role === 'student').map(m => `${m.studentKind ?? 'answer'}:${m.content}`)
        );
        const current = untrack(() => pending);
        const next = current.filter(p => !confirmed.has(`${p.studentKind}:${p.content}`));
        if (next.length !== current.length) pending = next;
    });

    function submit() {
        const text = input.trim();
        if (!text || disabled) return;
        pending = [
            ...pending,
            {
                id: `pending-${Date.now()}`,
                content: text,
                studentKind: mode
            }
        ];
        onSend(text, mode);
        input = '';
        if (mode === 'question') mode = 'answer';
    }

    $effect(() => {
        void rows;
        void streamingMsg;
        void broadcastStreamingMsg;
        tick().then(() => {
            if (chatEl) chatEl.scrollTop = chatEl.scrollHeight;
        });
    });

    // Refocus the composer whenever the teacher finishes (input re-enables).
    $effect(() => {
        const isDisabled = disabled;
        if (prevDisabled && !isDisabled) {
            tick().then(() => inputEl?.focus());
        }
        prevDisabled = isDisabled;
    });

    function studentLabel(kind: StudentMessageKind | undefined): string {
        return kind === 'question' ? 'Your question' : 'Your answer';
    }
</script>

<section class="teacher-chat">
    <div class="chat-messages" bind:this={chatEl}>
        {#each rows as row (row.kind === 'pending' ? row.pending.id : row.msg.id)}
            {#if row.kind === 'pending'}
                {@const p = row.pending}
                <div class="chat-msg student pending" class:question={p.studentKind === 'question'}>
                    <span
                        class="msg-label"
                        class:answer-label={p.studentKind !== 'question'}
                        class:question-label={p.studentKind === 'question'}
                    >
                        {studentLabel(p.studentKind)}
                    </span>
                    <p class="msg-content">{p.content}</p>
                </div>
            {:else}
                {@const msg = row.msg}
                <div
                    class="chat-msg"
                    class:teacher={msg.role === 'teacher'}
                    class:student={msg.role === 'student'}
                    class:question={msg.role === 'student' && msg.studentKind === 'question'}
                    class:broadcast={msg.broadcast}
                    class:individual={!msg.broadcast && msg.role === 'teacher'}
                    class:streaming={activeStreamIds.has(msg.id)}
                >
                    {#if msg.broadcast && msg.role === 'teacher'}
                        <span class="msg-label broadcast-label">To everyone</span>
                    {:else if msg.role === 'teacher'}
                        <span class="msg-label individual-label">To you</span>
                    {:else if msg.role === 'student'}
                        <span
                            class="msg-label"
                            class:answer-label={msg.studentKind !== 'question'}
                            class:question-label={msg.studentKind === 'question'}
                        >
                            {studentLabel(msg.studentKind)}
                        </span>
                    {/if}
                    <p class="msg-content">
                        {msg.content}{#if activeStreamIds.has(msg.id)}<span class="cursor">|</span>{/if}
                    </p>
                    {#if msg.imageUrl}
                        <img src={msg.imageUrl} alt="Concept diagram" class="concept-image" />
                    {/if}
                </div>
            {/if}
        {/each}

        <div class="composer">
            <div class="mode-toggle" role="group" aria-label="Message type">
                <button
                    type="button"
                    class="mode-btn"
                    class:active={mode === 'answer'}
                    onclick={() => (mode = 'answer')}
                    {disabled}
                    data-testid="mode-answer"
                >
                    Answer
                </button>
                <button
                    type="button"
                    class="mode-btn"
                    class:active={mode === 'question'}
                    onclick={() => (mode = 'question')}
                    {disabled}
                    data-testid="mode-ask"
                >
                    Ask
                </button>
            </div>
            <div class="chat-input-row">
                <input
                    bind:this={inputEl}
                    bind:value={input}
                    placeholder={mode === 'question' ? "What's confusing? Ask the teacher…" : 'Type your answer…'}
                    class="chat-input"
                    class:ask-mode={mode === 'question'}
                    onkeydown={e => e.key === 'Enter' && !e.shiftKey && submit()}
                    {disabled}
                    data-testid="chat-input"
                />
                <button class="send-btn" onclick={submit} disabled={disabled || !input.trim()} type="button">
                    Send
                </button>
            </div>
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
    .chat-msg.student.question {
        background: oklch(0.22 0.06 55);
        border: 1px solid oklch(0.35 0.08 55);
    }
    .chat-msg.student.pending {
        opacity: 0.85;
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
    .answer-label {
        background: oklch(0.25 0.06 210);
        color: oklch(0.85 0.1 210);
        border-left: 3px solid oklch(0.55 0.18 210);
        align-self: flex-end;
    }
    .question-label {
        background: oklch(0.25 0.06 55);
        color: oklch(0.88 0.12 55);
        border-left: 3px solid oklch(0.65 0.16 55);
        align-self: flex-end;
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
    .chat-msg.student.question .msg-content {
        color: oklch(0.92 0.06 55);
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
    .composer {
        display: flex;
        flex-direction: column;
        gap: 0.375rem;
        width: 100%;
        margin-top: 0.25rem;
        flex-shrink: 0;
    }
    .mode-toggle {
        display: flex;
        gap: 0;
        width: fit-content;
        border: 1px solid oklch(0.3 0.02 240);
        border-radius: 0.375rem;
        overflow: hidden;
    }
    .mode-btn {
        padding: 0.3rem 0.75rem;
        background: oklch(0.16 0.01 240);
        border: none;
        color: oklch(0.65 0.02 240);
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
    }
    .mode-btn.active {
        background: oklch(0.28 0.06 210);
        color: oklch(0.92 0.05 210);
    }
    .mode-btn.active:nth-child(2) {
        background: oklch(0.28 0.07 55);
        color: oklch(0.92 0.08 55);
    }
    .mode-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
    }
    .chat-input-row {
        display: flex;
        gap: 0.375rem;
        width: 100%;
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
    .chat-input.ask-mode {
        border-color: oklch(0.4 0.08 55);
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
</style>
