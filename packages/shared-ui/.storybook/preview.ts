import type { Preview } from '@storybook/svelte-vite';
import '../src/styles/tokens.css';
import '../src/styles/base.css';

const preview: Preview = {
    parameters: {
        controls: {
            matchers: {
                color: /(background|color)$/i,
                date: /Date$/i
            }
        },
        backgrounds: {
            options: {
                dark: {
                    name: 'dark',
                    value: '#0f172a'
                },

                darker: {
                    name: 'darker',
                    value: '#020617'
                },

                light: {
                    name: 'light',
                    value: '#f1f5f9'
                }
            }
        },
        viewport: {
            options: {
                mobile: {
                    name: 'Mobile',
                    styles: {
                        width: '375px',
                        height: '667px'
                    }
                },
                tablet: {
                    name: 'Tablet',
                    styles: {
                        width: '768px',
                        height: '1024px'
                    }
                },
                desktop: {
                    name: 'Desktop',
                    styles: {
                        width: '1280px',
                        height: '720px'
                    }
                }
            }
        }
    },

    initialGlobals: {
        backgrounds: {
            value: 'dark'
        }
    }
};

export default preview;
