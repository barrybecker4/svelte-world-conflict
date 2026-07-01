import type { Meta, StoryObj } from '@storybook/svelte-vite';
import CollapsibleSidePanelDemo from './CollapsibleSidePanelDemo.svelte';

const meta = {
    title: 'Layout/CollapsibleSidePanel',
    component: CollapsibleSidePanelDemo,
    tags: ['autodocs'],
    parameters: {
        layout: 'fullscreen'
    },
    argTypes: {
        open: { control: 'boolean' },
        panelWidth: { control: 'text' }
    }
} satisfies Meta<typeof CollapsibleSidePanelDemo>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        open: false,
        panelWidth: '320px'
    }
};

export const PanelOpen: Story = {
    args: {
        open: true,
        panelWidth: '320px'
    },
    parameters: {
        viewport: { defaultViewport: 'mobile1' }
    }
};

export const WidePanel: Story = {
    args: {
        open: false,
        panelWidth: '400px'
    }
};
