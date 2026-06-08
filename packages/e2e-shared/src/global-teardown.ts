async function globalTeardown() {
    await new Promise((resolve) => setTimeout(resolve, 500));
}

export default globalTeardown;
