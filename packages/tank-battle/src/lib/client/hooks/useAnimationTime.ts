export function createAnimationTime() {
    let time = Date.now();
    let frameId: number | null = null;

    function tick() {
        time = Date.now();
        frameId = requestAnimationFrame(tick);
    }

    function start() {
        if (frameId === null) {
            frameId = requestAnimationFrame(tick);
        }
    }

    function stop() {
        if (frameId !== null) {
            cancelAnimationFrame(frameId);
            frameId = null;
        }
    }

    return {
        getTime: () => time,
        start,
        stop
    };
}
