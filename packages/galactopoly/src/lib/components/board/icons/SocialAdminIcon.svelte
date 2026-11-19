<script lang="ts">
    import SocialAdminIconSvg from './SocialAdminIcon.svg?raw';
    import { extractSvgContent } from '#lib/utils/svgUtils.js';

    const socialAdminContent = $derived(extractSvgContent(SocialAdminIconSvg));
</script>

<div class="social-admin-icon">
    <svg viewBox="0 0 100 100" class="social-admin-icon-svg" xmlns="http://www.w3.org/2000/svg">
        {@html socialAdminContent}
    </svg>
</div>

<style>
    .social-admin-icon {
        position: absolute;
        top: 60%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 70%;
        height: 70%;
        z-index: 10;
        pointer-events: none;
        opacity: 0.6;
    }

    .social-admin-icon-svg {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.3));
    }
</style>
