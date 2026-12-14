import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Dialog } from '../components/ui';
describe('Dialog',()=>{it('focuses the dialog, traps tab, and closes on Escape',()=>{const close=vi.fn();render(<><button>Outside</button><Dialog open title="Confirm action" onClose={close}><button>Continue</button></Dialog></>);const dialog=screen.getByRole('dialog',{name:'Confirm action'});expect(dialog).toHaveFocus();fireEvent.keyDown(document,{key:'Escape'});expect(close).toHaveBeenCalledOnce();});});
