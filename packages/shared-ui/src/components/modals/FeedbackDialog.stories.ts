import type { Meta, StoryObj } from '@storybook/svelte-vite';
import { defaultModalStoryParameters } from '../../../.storybook/modalStoryParameters';
import FeedbackDialog from './FeedbackDialog.svelte';

const meta = {
    title: 'Modals/FeedbackDialog',
    component: FeedbackDialog,
    tags: ['autodocs'],
    parameters: defaultModalStoryParameters,
    argTypes: {
        isOpen: {
            control: { type: 'boolean' }
        },
        gameName: {
            control: { type: 'text' }
        },
        gameVersion: {
            control: { type: 'text' }
        },
        playerName: {
            control: { type: 'text' }
        }
    }
} satisfies Meta<typeof FeedbackDialog>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        isOpen: true,
        gameName: 'World Conflict',
        gameVersion: '1.0.0',
        playerName: 'TestPlayer'
    }
};

export const Closed: Story = {
    args: {
        isOpen: false,
        gameName: 'World Conflict',
        gameVersion: '1.0.0',
        playerName: 'TestPlayer'
    }
};

export const WithoutPlayerName: Story = {
    args: {
        isOpen: true,
        gameName: 'Galactic Conflict',
        gameVersion: '2.1.0',
        playerName: ''
    }
};

export const CustomGameInfo: Story = {
    args: {
        isOpen: true,
        gameName: 'Custom Game',
        gameVersion: '3.0.0-beta',
        playerName: 'Player123'
    }
};
