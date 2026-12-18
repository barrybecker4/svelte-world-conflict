<script lang="ts">
    import type { QuizQuestion } from '#lib/campaign/quizzes.js';
    import {
        applyQuizPick,
        initialQuizState,
        isChoiceDisabled,
        quizChoiceClass,
        quizStatusText,
        type QuizInteractionState
    } from '#lib/campaign/quizInteraction.js';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        question?: QuizQuestion;
        onanswered?: (correct: boolean) => void;
    }

    const defaultQuestion: QuizQuestion = {
        prompt: 'What does an attacker try to create against a signature scheme?',
        choices: [
            { id: 'a', label: 'A decryption of the message', correct: false },
            { id: 'b', label: 'A forgery that verifies without the secret', correct: true },
            { id: 'c', label: 'A faster hash function', correct: false }
        ],
        explanation: 'Signatures prove approval. Attackers forge; they do not “decrypt” the message.'
    };

    let { question = defaultQuestion, onanswered }: Props = $props();

    let state = $state<QuizInteractionState>(initialQuizState());
    const status = $derived(quizStatusText(state, question));

    function pick(id: string) {
        const next = applyQuizPick(state, question, id);
        if (next === state) return;
        state = next;
        playSoundSafe(audioSystem, next.solved ? SOUNDS.QUIZ_OK : SOUNDS.QUIZ_BAD);
    }

    function continueAfterCorrect() {
        if (!state.solved) return;
        onanswered?.(true);
    }
</script>

<div class="quiz" data-testid="quiz-moment">
    <header class="head">
        <ToyBadge />
        <h3>Quiz moment</h3>
        <ExplainTip
            text="Choose an answer to see why. A wrong pick rules out that choice so you can try again."
            testid="quiz-moment-tip"
        />
    </header>

    <p class="prompt" data-testid="quiz-prompt">{question.prompt}</p>

    <div class="choices" role="group" aria-label="Answers">
        {#each question.choices as choice}
            {@const klass = quizChoiceClass(state, question, choice.id)}
            <button
                type="button"
                class="choice"
                class:correct={klass === 'correct'}
                class:wrong={klass === 'wrong'}
                data-testid={`quiz-choice-${choice.id}`}
                disabled={isChoiceDisabled(state, choice.id)}
                onclick={() => pick(choice.id)}
            >
                {choice.label}
            </button>
        {/each}
    </div>

    <p
        class="status"
        class:ok={state.solved}
        class:bad={!state.solved && state.lastPick !== null}
        data-testid="quiz-status"
        aria-live="polite"
    >
        {status}
    </p>

    {#if state.solved && onanswered}
        <button type="button" class="continue" data-testid="quiz-continue" onclick={continueAfterCorrect}>
            Continue
        </button>
    {/if}
</div>

<style>
    .quiz {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .prompt {
        margin: 0;
        font-size: 1rem;
        font-weight: 600;
        color: #e2e8f0;
    }
    .choices {
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .choice {
        min-height: 48px;
        text-align: left;
        padding: 0.65rem 0.85rem;
        border-radius: 0.4rem;
        border: 1px solid #475569;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
    }
    .choice:disabled {
        cursor: default;
    }
    .choice:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .choice.correct {
        border-color: #5eead4;
        background: color-mix(in srgb, #5eead4 18%, #0f172a);
    }
    .choice.wrong {
        border-color: #f87171;
        background: color-mix(in srgb, #f87171 18%, #0f172a);
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
    .status.ok {
        color: #5eead4;
    }
    .status.bad {
        color: #fca5a5;
    }
    .continue {
        align-self: flex-start;
        min-height: 44px;
        padding: 0.4rem 0.85rem;
        border-radius: 0.35rem;
        border: 1px solid var(--game-accent-500);
        background: var(--game-accent-800);
        color: #ecfeff;
        font-weight: 600;
        cursor: pointer;
        touch-action: manipulation;
    }
    .continue:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
</style>
