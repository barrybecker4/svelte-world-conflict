/** Storybook layout for fixed-position modals (fullscreen canvas + tall docs iframe). */
export function modalStoryParameters(docsStoryHeight: string) {
    return {
        layout: 'fullscreen' as const,
        docs: {
            story: {
                height: docsStoryHeight
            }
        }
    };
}

export const compactModalStoryParameters = modalStoryParameters('420px');
export const defaultModalStoryParameters = modalStoryParameters('480px');
export const mediumModalStoryParameters = modalStoryParameters('520px');
export const largeModalStoryParameters = modalStoryParameters('640px');
export const extraLargeModalStoryParameters = modalStoryParameters('720px');
