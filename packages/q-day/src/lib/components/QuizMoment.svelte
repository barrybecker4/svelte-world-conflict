<script lang="ts">
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    const question = {
        prompt: 'What does an attacker try to create against a signature scheme?',
        choices: [
            { id: 'a', label: 'A decryption of the message', correct: false },
            { id: 'b', label: 'A forgery that verifies without the secret', correct: true },
            { id: 'c', label: 'A faster hash function', correct: false }
        ],
        explanation: 'Signatures prove approval. Attackers forge; they do not “decrypt” the message.'
    };

    let picked = $state<string | null>(null);
    const answered = $derived(picked !== null);
    const correct = $derived(picked === 'b');
    const status = $derived(
        !answered
            ? 'Choose one answer.'
            : correct
              ? `Correct — ${question.explanation}`
              : `Not quite — ${question.explanation}`
    );
</script>

<div class="quiz" data-testid="quiz-moment">
    <header class="head">
        <ToyBadge />
        <h3>Quiz moment</h3>
        <ExplainTip
            text="A quick check that you are thinking in forge/sign language, not encrypt/decrypt."
            testid="quiz-moment-tip"
        />
    </header>

    <p class="prompt" data-testid="quiz-prompt">{question.prompt}</p>

    <div class="choices" role="group" aria-label="Answers">
        {#each question.choices as choice}
            <button
                type="button"
                class="choice"
                class:correct={answered && choice.correct}
                class:wrong={answered && picked === choice.id && !choice.correct}
                data-testid={`quiz-choice-${choice.id}`}
                disabled={answered}
                onclick={() => (picked = choice.id)}
            >
                {choice.label}
            </button>
        {/each}
    </div>

    <p
        class="status"
        class:ok={answered && correct}
        class:bad={answered && !correct}
        data-testid="quiz-status"
        aria-live="polite"
    >
        {status}
    </p>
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
</style>
