import type { Meta, StoryObj } from '@storybook/svelte-vite';
import EditablePlayerName from './EditablePlayerName.svelte';

const meta = {
    title: 'Lobby/EditablePlayerName',
    component: EditablePlayerName,
    tags: ['autodocs'],
    argTypes: {
        playerName: {
            control: { type: 'text' }
        },
        placeholder: {
            control: { type: 'text' }
        },
        maxlength: {
            control: { type: 'number' }
        }
    }
} satisfies Meta<EditablePlayerName>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
    args: {
        playerName: 'Player1',
        placeholder: 'Enter your name',
        maxlength: 30
    },
    render: args => ({
        Component: EditablePlayerName,
        props: args,
        on: {
            nameChange: (name: string) => {
                console.log('Name changed to:', name);
            }
        }
    })
};

export const LongName: Story = {
    args: {
        playerName: 'VeryLongPlayerName123',
        placeholder: 'Enter your name',
        maxlength: 30
    },
    render: args => ({
        Component: EditablePlayerName,
        props: args,
        on: {
            nameChange: (name: string) => {
                console.log('Name changed to:', name);
            }
        }
    })
};

export const EmptyName: Story = {
    args: {
        playerName: '',
        placeholder: 'Enter your name',
        maxlength: 30
    },
    render: args => ({
        Component: EditablePlayerName,
        props: args,
        on: {
            nameChange: (name: string) => {
                console.log('Name changed to:', name);
            }
        }
    })
};

export const CustomPlaceholder: Story = {
    args: {
        playerName: 'Guest',
        placeholder: 'Type your name here',
        maxlength: 20
    },
    render: args => ({
        Component: EditablePlayerName,
        props: args,
        on: {
            nameChange: (name: string) => {
                console.log('Name changed to:', name);
            }
        }
    })
};
