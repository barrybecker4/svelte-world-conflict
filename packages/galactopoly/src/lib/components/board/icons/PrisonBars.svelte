<div class="prison-bars">
    <svg viewBox="0 0 32 24" fill="none" xmlns="http://www.w3.org/2000/svg" class="prison-bars-icon">
        <!-- Jail bars (wider to accommodate multiple prisoners) -->
        <line x1="2" y1="4" x2="2" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="6" y1="4" x2="6" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="10" y1="4" x2="10" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="14" y1="4" x2="14" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="18" y1="4" x2="18" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="22" y1="4" x2="22" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="26" y1="4" x2="26" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="30" y1="4" x2="30" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="1" y1="4" x2="31" y2="4" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
        <line x1="1" y1="20" x2="31" y2="20" stroke="#666" stroke-width="1.2" stroke-linecap="round" />
    </svg>
</div>

<style>
    .prison-bars {
        position: absolute;
        top: 60%;
        left: 50%;
        transform: translate(-50%, calc(-50% + 5px));
        z-index: 15;
        width: 75%;
        height: 65%;
        pointer-events: none;
    }

    .prison-bars-icon {
        width: 100%;
        height: 100%;
        filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.5));
    }
</style>
