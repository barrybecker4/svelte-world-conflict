<script lang="ts">
    import {
        GAME_TITLE,
        SRD_ATTRIBUTION,
        TRADEMARK_NOTICE,
        UNOFFICIAL_DISCLAIMER
    } from '$lib/gameBranding';
</script>

<footer class="legal-footer" aria-label="Legal notices">
    <p class="legal-title">{GAME_TITLE}</p>
    <p>{UNOFFICIAL_DISCLAIMER}</p>
    <p>{TRADEMARK_NOTICE}</p>
    <p>{SRD_ATTRIBUTION}</p>
    <p>
        <a href="/ATTRIBUTION.md">Full attribution &amp; licenses</a>
    </p>
</footer>

<style>
    .legal-footer {
        margin-top: auto;
        padding: 1.25rem 1rem 2rem;
        max-width: 48rem;
        margin-left: auto;
        margin-right: auto;
        font-size: 0.7rem;
        line-height: 1.45;
        color: rgb(120 113 108);
        border-top: 1px solid rgb(41 37 36);
    }

    .legal-title {
        font-size: 0.75rem;
        font-weight: 600;
        color: rgb(168 162 158);
        margin-bottom: 0.35rem;
    }

    .legal-footer p {
        margin: 0 0 0.5rem;
    }

    .legal-footer a {
        color: rgb(251 191 36);
        text-decoration: underline;
    }

    .legal-footer a:hover {
        color: rgb(253 224 71);
    }
</style>
